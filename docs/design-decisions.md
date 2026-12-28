# Design decisions and trade-offs

The questions people ask about this project, with short answers and where to look.
Longer explanations are in the linked docs.

## Payments

### How does a payment stay private on strangers' phones?

Hybrid encryption, the same pattern TLS uses. The sender's phone makes a fresh
AES-256 key, encrypts the payment with **AES-256-GCM**, and encrypts only that key
with the bank's **RSA-OAEP** public key. Strangers carry bytes they can't read.
GCM is *authenticated*: flipping a single bit makes decryption fail, so a packet
can't be altered either. (`HybridCryptoService`; [How it works, "Problem 1"](how-it-works.md#problem-1-untrusted-intermediates))

### Three bridges upload the same packet at the same moment. Why isn't it paid three times?

The first thing the bank does is hash the ciphertext and **claim** the hash with
Redis `SET key NX EX 86400`, which is atomic across all replicas. One upload wins,
and the others get `DUPLICATE_DROPPED` before any decryption. A unique index on
`transactions.packet_hash` backs it up if Redis ever loses the key.
`IdempotencyConcurrencyTest` fires 3 threads at once and checks that exactly one settles.

**Why hash the ciphertext?** The packet id can be rewritten by a stranger, and the
cleartext needs an expensive RSA decryption first. The ciphertext is identical for
every copy of one payment, and any change to it breaks the GCM tag.

### What stops someone replaying a captured packet next week?

Inside the encrypted payload are a **nonce** and **signedAt**. Packets older than
24 hours are refused, and a replay of a recent one is byte-identical, so the
duplicate check catches it. Neither field can be changed without breaking GCM.

### Two payments touch the same account at once. How do you avoid lost updates and deadlocks?

Settlement locks both account rows with `SELECT … FOR UPDATE`, **always in
alphabetical order of UPI ID**, so A→B and B→A can't deadlock. The first version
used optimistic locking. The load test showed 15% of payments failing on four hot
accounts, so I changed it, and wrote a test (40 simultaneous payments, both
directions, real PostgreSQL) that fails on the old code. ([load-testing.md](load-testing.md))

### Why is the PIN checked before the transaction?

BCrypt is slow on purpose (about 60 ms). Checked while the rows were locked, it
capped the system at about 25 payments/s. Moving it before the lock gave about
4× the throughput. The lockout state is re-checked under the lock, so a PIN locked
in between is still refused.

## Architecture

### Why a queue? Why not settle during the upload?

The bridge phone only carries the packet, so it shouldn't wait for settlement.
The bank stores the packet and answers **202 ACCEPTED** in milliseconds, and
settlement workers process the queue. Bursts wait in the queue instead of failing,
and workers can be scaled on their own. Under 100 payments/s on Kubernetes the API
kept answering while workers scaled from 1 to 4 and cleared a 5,400-payment backlog.
([kubernetes.md](kubernetes.md))

### What if the database commit succeeds but publishing to RabbitMQ fails?

That's the **dual-write problem**, and a transactional outbox solves it. The
payment row and an outbox row are written in one database transaction. A relay
publishes from the outbox with publisher confirms, and re-publishes anything
unconfirmed. Workers are idempotent, so a message delivered twice settles once.
([queues-and-jobs.md](queues-and-jobs.md))

### Why RabbitMQ rather than Kafka?

This is a **work queue**: each payment is handled once, acknowledged on its own,
retried with back-off, and sent to a dead-letter queue if it keeps failing.
RabbitMQ does all of that out of the box. Kafka is a replayable log for streaming
and many consumers. It is more to run and a poorer fit at this scale.

### What does Redis do, and what happens if it goes down?

Duplicate claims, rate limiting (a token bucket in one Lua script), the logout
revocation list, and the balance cache. Nothing in it is the source of truth:
- duplicate checks fall back to the database's unique index;
- rate limiting fails **open** (and logs it);
- the cache is rebuilt from the database.

### How is the cache kept correct?

Cache-aside on balances, evicted when a payment settles. The eviction runs
**after the transaction commits**. Otherwise a read at the same moment could put
the old balance back. A 5-minute TTL is the safety net.

### How does it scale?

- **The API is stateless.** JWT auth, and state in PostgreSQL and Redis, so NGINX can
  balance replicas with `least_conn`.
- **Autoscaling.** On Kubernetes, HPAs scale the API (2→4) and the workers (1→4)
  on CPU.
- **A shared RSA key.** Every replica can decrypt every packet.
- **Live updates.** The STOMP broker is in memory per instance, so events go through
  a RabbitMQ **fanout** exchange to every notification-service instance. Bob gets
  his popup whichever instance he's connected to.

### Why microservices for a demo?

To show where the boundaries fall and what they cost. The split follows how each
part scales and fails:
- the API scales with uploads, and workers with settlement backlog;
- the mesh simulator stands in for phones, outside the bank;
- notifications are best-effort, so a WebSocket outage never blocks a payment.

The price is a gateway, contract tests between services, and more to deploy.

## Security

### How does auth work, and how does logout work with JWTs?

Short-lived JWTs (60 minutes) with a USER or ADMIN role. A JWT can't be deleted,
so on logout its `jti` goes into Redis until it would have expired, and every
request checks that list. WebSockets can't send headers, so the token travels in
the STOMP `CONNECT` frame and gets the same checks. ([security.md](security.md))

### How do you stop users seeing each other's payments?

Every query is scoped to the caller. Asking for someone else's payment returns
**404**, not 403, so ids can't be probed. The AI assistant has no credentials of
its own: it calls the bank **with the user's token**, so it can never see more
than the user can. A test checks that a prompt-injection attempt moves no money.

## Data

### Which indexes, and how do you know they help?

Composite indexes that match the real queries, measured with `EXPLAIN ANALYZE` on
500,000 rows. A user's latest payments went from 23.9 ms to 0.24 ms
(about 100×). One query that returns about 5,000 scattered rows got **no** gain,
which is why each index is measured rather than assumed. ([indexing.md](indexing.md))

## AI

### What is RAG here, and why hybrid search?

The assistant answers questions about the project from its own docs. Chunks are
stored in PostgreSQL with **pgvector**. Search combines vector similarity with
full-text search, because exact terms such as `stale_packet` are found better by
keywords. Without an embedding model it falls back to keywords alone. ([ai.md](ai.md))

### Why fine-tune a small model?

Payment explanations are narrow and repetitive, so a 0.5B model fine-tuned with
**QLoRA** on a free Colab GPU beats a general model. It scored 0.48 → **1.00** on
120 held-out payments and answers in about 1.4 s on a laptop CPU, against 6.5 s for
the 3B fallback. The service uses it when installed and says which model answered.

## Testing and operations

### How is it tested?

- **267 tests.** Unit tests; integration tests on real PostgreSQL, Redis and
  RabbitMQ (Testcontainers); contract tests between services; React component
  tests.
- **Playwright** drives the real app in Chromium against the full stack, with an
  axe accessibility scan of every page.
- **CI** also runs a k6 load test and deploys to a throwaway Kubernetes cluster on
  every push. ([ci-cd.md](ci-cd.md))

### How would you know it's broken in production?

Prometheus metrics: payment outcomes, latency, queue depth, dead letters, 429s and
PIN lockouts. A Grafana dashboard shows them, and 12 alert rules watch them. JSON
logs carry a request id from the gateway. A reconciliation job recomputes every
balance from the ledger every 5 minutes. ([monitoring.md](monitoring.md))

### What was the hardest bug?

The load test. Every unit test passed, yet 15% of payments failed at 20/s, because
optimistic locking ran out of retries on hot accounts. Fixing it (ordered
pessimistic locks) exposed the next limit, a slow BCrypt check held under the lock.
Both were found by measuring, not by reading the code.

### What would change for a real bank?

See ["What's NOT real" in How it works](how-it-works.md#whats-not-real-and-what-would-change-for-production). The main gaps:
- the bank's private key in an HSM or a key vault;
- the phone side on Android, over real Bluetooth LE or Wi-Fi Direct;
- bridges proving they are real devices (device attestation);
- the PIN verified by the issuing bank, and NPCI instead of our own ledger;
- managed, replicated PostgreSQL and Redis, and alerts that page someone.

The cryptography and duplicate protection would stay much as they are.
