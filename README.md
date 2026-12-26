# UPI Offline Mesh — Demo

[![CI](https://github.com/Monalisakondpan/offline-upi-mesh/actions/workflows/ci.yml/badge.svg)](https://github.com/Monalisakondpan/offline-upi-mesh/actions/workflows/ci.yml)

A Spring Boot backend that demonstrates **offline UPI payments routed through a Bluetooth-style mesh network**. You're in a basement with zero connectivity. You send your friend ₹500. Your phone encrypts the payment, broadcasts it to nearby phones, and the packet hops device-to-device until *some* phone walks outside, gets 4G, and silently uploads it to this backend. The backend decrypts, deduplicates, and settles.

This repo is the **server side** of that system, a **React web app** to use it, and a software simulator of the mesh, so you can demo the whole flow on a single laptop without any real Bluetooth hardware.

![Demo: Alice signs in, sends Bob ₹500 across the mesh, opens the receipt, then the operator console](docs/images/demo.gif)

| Send money: the packet hops phone to phone, then the bridge uploads it | Operator console: live activity, by outcome |
|---|---|
| ![Send money](docs/images/send.png) | ![Admin overview](docs/images/admin-overview.png) |
| **History** with search and filters | **The mesh** (light theme) |
| ![History](docs/images/history.png) | ![Mesh](docs/images/mesh-light.png) |

---

## Table of Contents

1. [What this demo proves](#what-this-demo-proves)
2. [How to run it](#how-to-run-it) (and [the web app](#the-web-app))
3. [The demo flow (step by step)](#the-demo-flow-step-by-step)
4. [Architecture](#architecture)
5. [The three hard problems and how they're solved](#the-three-hard-problems-and-how-theyre-solved)
6. [File-by-file walkthrough](#file-by-file-walkthrough)
7. [API reference](#api-reference)
8. [Tests](#tests)
9. [What's NOT real (and what would change for production)](#whats-not-real-and-what-would-change-for-production)
10. [Honest limitations of the concept](#honest-limitations-of-the-concept)

---

## What this demo proves

The system shows three things working end to end:

1. **A payment can travel from sender to backend through untrusted intermediaries** without any of them being able to read or tamper with it. (Hybrid RSA + AES-GCM encryption.)
2. **Even if the same payment reaches the backend simultaneously through multiple bridge nodes, it settles exactly once.** (Idempotency via atomic compare-and-set on the ciphertext hash.)
3. **A tampered or replayed packet is rejected** before it touches the ledger.

Around that core sits a production-style backend: JWT login with USER/ADMIN roles, UPI PIN
verification with lockout, Redis-backed rate limiting, idempotency and caching, PostgreSQL
with Flyway migrations, and a payment state machine. Uploads are accepted in milliseconds and
settled in the background from a RabbitMQ queue (transactional outbox, dead-letter queue,
ShedLock-guarded jobs, ledger reconciliation), with results pushed live over WebSocket. It runs as
**four microservices behind an NGINX API gateway** (payment-service, settlement-worker,
mesh-simulator, notification-service), on Docker Compose or **Kubernetes** with autoscaling.
It ships through a GitHub Actions pipeline that also deploys it to a throwaway Kubernetes
cluster, is monitored with Prometheus and Grafana, and is load-tested with k6.

An **AI layer runs entirely on free local models** (Ollama): an **ai-assistant** service with
**RAG** over the project's docs (pgvector + full-text, hybrid search), a **tool-using agent**
that answers questions about your own payments with your own permissions, an **MCP server** so
Claude Code or Claude Desktop can use the bank, and a **QLoRA fine-tuned** 0.5B model that
explains payments ([docs/ai.md](docs/ai.md)).

The **web app** (`frontend/`) is React 19 + TypeScript (strict) with TanStack Query for
server-state caching, Zustand for session and theme, Tailwind CSS and Recharts. It follows
payments live over WebSocket, has separate pages for users and the operator, a light and a
dark theme, and is tested with Vitest (component tests) and **Playwright** (real Chromium
against the full stack, with an **axe** accessibility scan of every page).

**Start with [docs/system-design.md](docs/system-design.md)** and [docs/design-decisions.md](docs/design-decisions.md) (the questions people ask, answered), then [docs/ai.md](docs/ai.md),
[docs/kubernetes.md](docs/kubernetes.md), [docs/security.md](docs/security.md),
[docs/queues-and-jobs.md](docs/queues-and-jobs.md),
[docs/indexing.md](docs/indexing.md), [docs/monitoring.md](docs/monitoring.md),
[docs/ci-cd.md](docs/ci-cd.md) and [docs/load-testing.md](docs/load-testing.md).

You'll see all of it in the web app.

---

## How to run it

### Prerequisites

- **JDK 21** installed and on PATH (or `JAVA_HOME` set). Check with `java -version`. Not needed for the all-in-Docker option below.
- **Docker Desktop** running (it hosts PostgreSQL and Redis). No Docker account needed.
- No Maven install needed (the wrapper handles it).

### Option A: everything in Docker (one command)

```cmd
docker compose --profile app --profile monitoring up -d --build
```

Builds the images and starts the gateway, the web app, 2× payment-service, a settlement
worker, mesh-simulator, 2× notification-service, the ai-assistant, PostgreSQL, Redis, RabbitMQ, Prometheus and Grafana.

| Service | URL |
|---|---|
| **Web app** (through the gateway) | http://localhost:8080 |
| RabbitMQ management | http://localhost:15673 (`upimesh`/`upimesh`) |
| Grafana (live metrics) | http://localhost:3001 (view without login; `admin`/`admin` to edit) |
| Prometheus (metrics, alerts) | http://localhost:9091 |

If port 8080 is taken, set another one: `APP_PORT=8088` (PowerShell: `$env:APP_PORT=8088` before the command).
Scale a part: `docker compose --profile app up -d --scale payment-service=3 --scale settlement-worker=2`.
Stop with `docker compose --profile app --profile monitoring down`. See [docs/monitoring.md](docs/monitoring.md).

### Option C: Kubernetes (Docker Desktop's cluster)

Enable Kubernetes in Docker Desktop (Settings → Kubernetes), then from Git Bash:

```bash
./k8s/deploy.sh          # build images, metrics-server, secrets, apply, wait
```

Open http://localhost:8090. Autoscaling, probes, and why each piece is there: [docs/kubernetes.md](docs/kubernetes.md).

### Option B: app from source, databases in Docker

#### Start the database

```cmd
docker compose up -d
```

This starts PostgreSQL 17 on **localhost:5434**, Redis 8 on **localhost:6380** and RabbitMQ 4 on **localhost:5673**. Data is kept in Docker volumes, so
balances and transactions survive restarts. On first start of the app, Flyway creates
the tables and seeds four demo accounts.

To browse the data (for example in pgAdmin): host `localhost`, port `5434`,
database `upimesh`, user `upimesh`, password `upimesh`.
`docker compose down -v` wipes everything and starts fresh.

### Run on Windows

Open a terminal in the project folder and run:

```cmd
mvnw.cmd spring-boot:run
```

On first start the server also generates its RSA keypair into `./keys/` (git-ignored)
and reuses it afterwards.

The first run downloads Maven (~10 MB) and all dependencies (~80 MB) — give it a couple of minutes. Subsequent runs start in a few seconds.

### Run on Mac/Linux

```bash
./mvnw spring-boot:run
```

Option B runs payment-service alone, for working on the backend: its API answers on
**http://localhost:8080/api**. For the web app, the mesh and live updates, use Option A.

### Sign in

Open the web app (**http://localhost:8080** with Option A, **:8090** on Kubernetes). You'll get a login screen. Click one of the demo logins to fill it in:

| Login | Password | Role | UPI PIN |
|---|---|---|---|
| `alice`, `bob`, `carol`, `dave` | `demo1234` | USER: sends from their own account | `1234` |
| `admin` | `admin1234` | ADMIN: sees everything, unlocks PINs, resets the mesh | — |

Tip: open a second browser window (or a private window) to be logged in as two people at once.

Or make your own: the **Create an account** link on the login screen asks for a name, a username, a password and a 4-digit UPI PIN. You get `<username>@demo` with ₹5,000 of demo money and are signed in straight away. Sign-up is limited to 3 per minute per IP and 500 logins in total (`upi.signup.*` in `application.properties`; set `upi.signup.enabled=false` to turn it off).

### Stop the server

`Ctrl+C` in the terminal.

### The web app

The stack above serves a production build of `frontend/`. To work on it with hot reload,
start the stack (Option A), then:

```bash
cd frontend
npm install
npm run dev          # http://localhost:5180; /api and /ws go to the gateway on :8088
```

Set `BACKEND_URL` to use another gateway, e.g. `BACKEND_URL=http://localhost:8080 npm run dev`.

| Command | What it does |
|---|---|
| `npm test` / `npm run test:coverage` | 74 component tests (Vitest, jsdom); coverage floor 85 % of lines |
| `npm run e2e` | 11 browser tests (Playwright) against the running stack; `BASE_URL` picks the gateway |
| `npm run screenshots` | Refreshes the pictures in `docs/images/` |
| `npm run lint` / `npm run typecheck` / `npm run build` | oxlint, TypeScript strict, production build |

Pages: **Home** (balance, recent payments), **Send** (the payment's trip across the mesh,
animated, with a step-by-step mode), **History** (search and filters kept in the address),
**payment details** (state timeline, AI explanation), **Mesh**, **Assistant** (AI chat), and
for the operator **Overview** (live activity chart), **Payments**, **Accounts** (unlock a
PIN, check the ledger) and **Pipeline** (queue depth, live).

### Run the tests

```cmd
mvnw.cmd verify
```

Runs payment-service's tests and the coverage gate (JaCoCo, at least 70% of lines). The other
services: `mvnw.cmd -f services/mesh-simulator/pom.xml verify` and the same for `services/notification-service`. Most tests use H2 in PostgreSQL mode with the same Flyway migrations. With Docker running, Testcontainers also starts a **real PostgreSQL 17 and Redis 8** for the integration tests. The report is at `target/site/jacoco/index.html`.

---

## The demo flow (step by step)

The web app walks through the full pipeline. The **Send** page runs all of it for you, and the **Mesh** page has a button for each stage. The intended sequence:

### Step 1 — Compose a payment

Log in as a user and open **Send**. Choose the receiver, amount and your UPI PIN (`1234`); the sender is always you. Turn on **Step by step** to pause at each stage, then click **Send**. Try a wrong PIN three times to see the account lock, then log in as `admin` and unlock it on **Accounts**.

**What actually happens on the backend:**
- The server pretends to be the sender's phone.
- It builds a `PaymentInstruction` with a unique nonce and current timestamp.
- It encrypts that with the server's RSA public key (using hybrid encryption — see below).
- It wraps the ciphertext in a `MeshPacket` with a TTL of 5.
- It hands the packet to `phone-sender`, an offline virtual device.

You'll see `phone-sender` now holds 1 packet.

### Step 2 — Run gossip rounds

The Send page runs the gossip for you. To do it by hand, open **Mesh** and click **Gossip round**, twice.

Each round, every device that holds a packet broadcasts it to every other device within "Bluetooth range" (which, in our simulator, means everyone). TTL decrements per hop.

After 1 round: every device holds the packet. After 2 rounds: still every device — TTL is just lower.

In the real system this would happen organically as people walk past each other in the basement.

### Step 3 — Bridge node walks outside

The Send page does this next (or click **Bridge upload** on the Mesh page).

`phone-bridge` is the only device with `hasInternet=true`. The app simulates that phone walking outside and getting 4G. It POSTs every packet it holds to `/api/bridge/ingest`.

The backend pipeline runs:
1. Hash the ciphertext (`SHA-256`).
2. Try to claim the hash in the idempotency cache.
3. If claimed: decrypt with the server's RSA private key.
4. Verify freshness (signedAt within 24 hours).
5. Run the debit/credit in a single DB transaction.

The Send page shows **Payment settled**, the receiver gets a live notification (open a second window signed in as them), and **View details** shows the state history (`RECEIVED → DECRYPTED → SETTLED`). Balances on **Home** have moved. Try sending more than Dave's ₹500 to see `REJECTED (insufficient_funds)`.

### Step 4 — Demonstrate idempotency (the killer feature)

Reset the mesh. Inject a single packet. Run gossip 2 times. Now **all 5 devices hold the same packet, including multiple bridges in a more complex setup**.

To really see idempotency in action, modify `MeshSimulatorService.java` to seed multiple bridge devices, or just:

1. Send one payment with **Step by step** on, and stop after the first step.
2. On **Mesh**, click **Gossip round** twice.
3. Click **Bridge upload**. Only `phone-bridge` is a bridge in the default seed, so just one upload happens.

To exercise the *concurrent duplicate* case properly, run the test:
```cmd
mvnw.cmd test -Dtest=IdempotencyConcurrencyTest#singlePacketDeliveredByThreeBridgesSettlesExactlyOnce
```

This test creates one packet, fires 3 threads at `BridgeIngestionService.ingest()` simultaneously, and verifies that exactly one settles, two are dropped as duplicates, and the sender is debited exactly once.

---

## Architecture

**Services** (full design, trade-offs and failure modes: [docs/system-design.md](docs/system-design.md)):

```
browser ─► gateway (NGINX) ─┬─ / (pages) ────────────► web ×2 (React app: static files on NGINX)
                            ├─ /api/mesh, /api/demo ─► mesh-simulator ×1 ─┐ uploads go back
                            │                                              │ through the gateway
                            ├─ /ws ──────────────────► notification-service ×2 ◄── RabbitMQ upi.events
                            ├─ /api/ai ──────────────► ai-assistant ×1 ──► Ollama (host) · pgvector · bank API (user's token)
                            └─ /api/** (the rest) ───► payment-service ×2..4 ──► RabbitMQ queue ──► settlement-worker ×1..4
                                                         PostgreSQL · Redis
```

**Inside payment-service**, what happens to one uploaded packet (queue mode splits it:
steps 1–3 answer the bridge with 202 ACCEPTED, the worker runs 4–7):

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         SENDER PHONE (offline)                          │
│  PaymentInstruction { sender, receiver, amount, pinHash, nonce, time }  │
│              │                                                          │
│              ▼ encrypt with server's RSA public key                     │
│   MeshPacket { packetId, ttl, createdAt, ciphertext }                   │
└──────────────────────────────────────┬──────────────────────────────────┘
                                       │ Bluetooth gossip
                                       ▼
        ┌─────────┐  hop   ┌─────────┐  hop   ┌─────────┐
        │stranger1│ ─────▶ │stranger2│ ─────▶ │ bridge  │ ◀── walks outside
        └─────────┘        └─────────┘        └────┬────┘     gets 4G
                                                   │
                                                   ▼ HTTPS POST
┌─────────────────────────────────────────────────────────────────────────┐
│            payment-service + settlement-worker (this project)           │
│                                                                         │
│  /api/bridge/ingest                                                     │
│       │                                                                 │
│       ▼                                                                 │
│  [1] hash ciphertext (SHA-256)                                          │
│       │                                                                 │
│       ▼                                                                 │
│  [2] IdempotencyService.claim(hash)  ◀── atomic putIfAbsent (≈ Redis    │
│       │                                  SETNX). Duplicates rejected    │
│       │                                  here, before any work.         │
│       ▼                                                                 │
│  [3] LedgerService.openOrResume()  ──▶ row in state RECEIVED            │
│       │       (unique packet_hash: replays are caught even after a      │
│       │        restart wipes the cache)                                 │
│       ▼                                                                 │
│  [4] HybridCryptoService.decrypt(ciphertext)          fail ──▶ FAILED   │
│       │       (RSA-OAEP unwraps AES key, AES-GCM decrypts payload       │
│       │        AND verifies the auth tag — tampering = exception)       │
│       ▼                                                                 │
│  [5] Validate fields, mark DECRYPTED               malformed ──▶ FAILED │
│       ▼                                                                 │
│  [6] Freshness check: signedAt within last 24h        stale ──▶ FAILED  │
│       ▼                                                                 │
│  [7] SettlementService.settle()            business rule ──▶ REJECTED   │
│       @Transactional: debit sender, credit receiver, ──▶ SETTLED        │
│       both account rows locked in a fixed order: no deadlocks           │
└────────────────────────────────────┬────────────────────────────────────┘
                                     ▼
                    PostgreSQL (schema managed by Flyway)
```

### Payment state machine

Every packet that reaches the backend becomes one row in `transactions` and moves
through these states. Every change is appended to `transaction_events`, so each
payment carries its own audit trail. Illegal moves (for example `SETTLED → REJECTED`)
throw an exception: see `TransactionStatus.java`.

```
RECEIVED ──► DECRYPTED ──► SETTLED     money moved
   │             ├──────► REJECTED    insufficient_funds, unknown_receiver, amount_exceeds_limit, ...
   │             └──────► FAILED      stale_packet, future_dated
   └────────────────────► FAILED      decryption_failed (tampered), malformed_* (garbage inside)
```

If something unexpected breaks mid-way (database down, concurrent update), the bridge
gets `ERROR`, the cache claim is released, and the next delivery of the same packet
resumes from the last saved state instead of being dropped as a duplicate.

---

## The three hard problems and how they're solved

### Problem 1: Untrusted intermediates

A random stranger's phone is carrying your transaction. How do you stop them from reading the amount or changing it?

**Solution: Hybrid encryption (RSA-OAEP + AES-GCM).**

The sender encrypts the payload with the server's public key. Only the server holds the private key, so intermediates see opaque ciphertext.

But RSA can only encrypt small data (~245 bytes for a 2048-bit key), and our payload is JSON that could exceed that. So we use the standard hybrid pattern:

1. Generate a fresh AES-256 key for *this packet*.
2. Encrypt the JSON with **AES-256-GCM** (fast + authenticated).
3. Encrypt just the AES key with **RSA-OAEP**.
4. Concatenate: `[256 bytes RSA-encrypted AES key][12 bytes IV][AES ciphertext + 16-byte GCM tag]`.

**Why GCM specifically?** It's authenticated encryption. If an intermediate flips one bit anywhere in the ciphertext, decryption throws an exception — the GCM tag won't verify. The server cannot be tricked into processing tampered data.

This is the same scheme TLS uses. See `HybridCryptoService.java`.

### Problem 2: The duplicate-storm

Three bridge nodes hold the same packet. They all walk outside at the same instant. They all POST to `/api/bridge/ingest` within milliseconds of each other. If you naively process all three, the sender is debited ₹1500 instead of ₹500.

**Solution: Atomic compare-and-set on the ciphertext hash.**

The very first thing the server does on receiving a packet is compute `SHA-256(ciphertext)` and try to "claim" that hash:

```java
// RedisIdempotencyService.java: SET upi:idem:{hash} {timestamp} NX EX 86400
Boolean claimed = redis.opsForValue().setIfAbsent(PREFIX + packetHash, Instant.now().toString(), ttl);
```

`SET ... NX` is atomic inside Redis, so even with several payment-service replicas, and 100 uploads of the same packet at the same instant, exactly one claim succeeds. Only the first claimer proceeds to decrypt and settle. The rest are short-circuited as `DUPLICATE_DROPPED`.

**Why hash the ciphertext, not the packetId or the cleartext?**
- `packetId` can be rewritten by a malicious intermediate. Two copies of the same payment could have different packetIds. Bad key.
- The cleartext requires decryption first. We want to dedupe *before* spending CPU on RSA.
- The ciphertext is authenticated by GCM, so any tampering is detectable on decrypt. Two legitimate deliveries of the same payment have byte-identical ciphertexts (AES is deterministic for a given key+IV+plaintext, and the same packet means the same key+IV+plaintext).

Without Redis (single instance, tests) `InMemoryIdempotencyService` does the same with `ConcurrentHashMap.putIfAbsent`, which is only correct while there is one server.

There's also a defense-in-depth fallback: `transactions.packet_hash` has a unique index. If the cache layer ever fails and two settlements somehow try to write the same hash, the database rejects the second one.

### Problem 3: Replay attacks

An attacker who captured a ciphertext weeks ago could replay it whenever convenient.

**Solution: Two layers.**

1. **Inside the encrypted payload**, the sender includes `signedAt` (epoch millis). The server rejects any packet older than 24 hours. The attacker can't change `signedAt` without breaking the GCM tag.
2. **Inside the encrypted payload**, the sender includes a **nonce** (UUID). Even if Alice legitimately sends Bob ₹100 twice, the nonces differ → ciphertexts differ → hashes differ → both settle. But a *replay* of one specific signed packet is byte-identical, so the idempotency cache catches it.

See `BridgeIngestionService.java` for the freshness check.

---

## File-by-file walkthrough

```
offline-upi-mesh/
├── pom.xml, src/                            payment-service (+ settlement-worker role): Spring Boot 3.5, Java 21
├── services/mesh-simulator/                 the simulated phones (own pom, own tests)
├── services/notification-service/           WebSocket live updates (own pom, own tests)
├── services/ai-assistant/                   Python FastAPI: RAG over docs/, tool-using agent, MCP server
├── finetune/                                QLoRA fine-tuning: dataset, training, evaluation, Colab notebook
├── frontend/                                React + TypeScript web app (Vite); Dockerfile + nginx/ for its image
│   ├── src/features/                        One folder per area: auth, pay, transactions, mesh, live, admin, assistant
│   └── e2e/                                 Playwright browser tests against the full stack (+ axe)
├── gateway/nginx.conf.template              API gateway: routing, load balancing, rate limits, request ids
├── Dockerfile                               One multi-stage, non-root image recipe for every service
├── docker-compose.yml                       Full stack; profiles: app, monitoring
├── k8s/                                     Kubernetes: kustomize manifests, HPAs, PDBs, deploy.sh
├── .github/workflows/ci.yml                 CI/CD: tests (Java, Python, web) → images ×5 (ghcr, Trivy) → compose smoke + Playwright + k6 → kind deploy
├── .github/dependabot.yml                   Weekly dependency update PRs
├── monitoring/prometheus/                   Scrape config (DNS discovery of every replica) + 12 alert rules
├── monitoring/grafana/                      Provisioned data source + "UPI Offline Mesh" dashboard
├── loadtest/payments.js                     k6: phones encrypt payments, bridges upload them
├── docs/system-design.md                    Architecture, service boundaries, scaling, failure modes
├── docs/design-decisions.md                 Trade-offs as questions and answers (why a queue, why RabbitMQ, ...)
├── docs/kubernetes.md                       Deploying, probes, autoscaling, secrets
├── docs/security.md                         Auth, roles, PIN, rate limiting, caching, CVE scan
├── docs/queues-and-jobs.md                  RabbitMQ, outbox, dead letters, ShedLock jobs, WebSocket
├── docs/indexing.md                         Why each index exists + measured speed-ups
├── docs/monitoring.md                       Metrics, dashboard, alerts, health checks, JSON logs
├── docs/ci-cd.md                            Pipeline stages, image design, supply chain
├── docs/load-testing.md                     Results, and the bugs the load tests found
├── scripts/                                 Index benchmark SQL, Grafana dashboard generator
└── src/main/
    ├── resources/
    │   ├── application.properties           PostgreSQL, Redis, RabbitMQ, JWT, rate limits, role, jobs
    │   ├── db/migration/V1..V8__*.sql       Flyway migrations: tables, indexes, seed data, outbox, shedlock
    └── java/com/demo/upimesh/
        ├── model/                           Entities, repositories, the payment state machine
        ├── crypto/                          RSA keypair (shared by all replicas) + hybrid decrypt
        ├── service/                         The ingestion pipeline, settlement, idempotency, accounts
        ├── security/                        JWT issuing/checking, roles, BCrypt, Redis rate limiter
        ├── controller/                      Auth, accounts, transactions, bridge upload, admin operations
        ├── queue/                           RabbitMQ topology, publisher (confirms), SettlementWorker
        ├── jobs/                            Outbox relay/rescue/cleanup, reconciliation, abandoned-payment sweeper
        ├── events/                          PaymentEvent → RabbitMQ fanout (for notification-service)
        ├── observability/                   Business metrics for Prometheus
        └── config/                          Scheduling, caching, X-Served-By / X-Request-ID filter

services/mesh-simulator/src/main/java/com/demo/upimesh/mesh/
├── phone/                                   PhoneCrypto (RSA-OAEP + AES-GCM), MeshPacket, PaymentInstruction
├── sim/                                     The 5 virtual phones and the gossip protocol
├── bank/BankClient.java                     The bank's public HTTP API: server key, upload, admin reset
├── web/                                     /api/demo/send, /api/mesh/{state,gossip,flush,reset}
└── security/                                Verifies payment-service's JWTs + Redis revocation

services/notification-service/src/main/java/com/demo/upimesh/notify/
├── LiveNotifier.java                        RabbitMQ listener → STOMP /user/queue/payments, /topic/ledger
├── StompAuthInterceptor.java                JWT on CONNECT; who may SUBSCRIBE to what
└── RabbitConfig.java, WebSocketConfig.java  One queue per replica on the upi.events fanout; /ws endpoint
```

---

## API reference

All `/api/**` calls except login and the server key need `Authorization: Bearer <token>`.

| Method | Path | Who | What it does |
|---|---|---|---|
| GET | `/` and any path outside `/api`, `/ws` | anyone | The web app (the `web` service; unknown paths get `index.html`) |
| POST | `/api/auth/login` | anyone (5/min per IP) | `{username, password}` → access token |
| POST | `/api/auth/register` | anyone (3/min per IP) | `{fullName, username, password, pin}` → opens `<username>@demo` with ₹5,000, returns an access token (201); 409 if the username is taken |
| POST | `/api/auth/logout` | logged in | Revokes the current token |
| GET | `/api/server-key` | anyone | Server's RSA public key + fingerprint |
| GET | `/api/me` | logged in | Who am I + my account (cached) |
| GET | `/api/directory` | logged in | Payees: VPA + name only |
| GET | `/api/accounts` | ADMIN | All accounts and balances |
| POST | `/api/admin/accounts/{vpa}/unlock-pin` | ADMIN | Clear a PIN lockout |
| GET | `/api/transactions` | logged in | USER: own latest 20 · ADMIN: everyone's |
| GET | `/api/transactions/search` | logged in | Filter and page: `status` (comma list), `direction` (ALL/SENT/RECEIVED), `q` (UPI ID part or id), `page`, `size` (max 50). USER: own only · ADMIN: everyone's |
| GET | `/api/transactions/{id}` | owner or ADMIN | One transaction with its state history (404 if not yours) |
| GET | `/api/mesh/state` | logged in | *mesh-simulator:* every virtual phone, and payments not yet at the bank |
| POST | `/api/demo/send` | USER (30/min per IP at the gateway) | *mesh-simulator:* encrypt a payment from your own account and put it on your phone |
| POST | `/api/mesh/gossip` | logged in | *mesh-simulator:* one round of gossip |
| POST | `/api/mesh/flush` | logged in | *mesh-simulator:* bridges upload to `/api/bridge/ingest`, in parallel, with your token |
| POST | `/api/mesh/reset` | ADMIN | *mesh-simulator:* empty the phones and clear the bank's duplicate cache |
| POST | `/api/bridge/ingest` | logged in (60/min) | **The production endpoint.** Real bridges POST here (202 when queued) |
| GET | `/api/admin/pipeline` | ADMIN | Queue depth, workers, dead letters, outbox backlog |
| GET | `/api/admin/stats` | ADMIN | Payments per state, from the database (same answer from any replica) |
| GET | `/api/admin/activity?minutes=60` | ADMIN | Finished payments per minute (5–180 min) by outcome, for the live chart; uses the `(status, received_at)` index |
| GET/POST | `/api/admin/idempotency`, `/api/admin/idempotency/clear` | ADMIN | Duplicate-check cache size / clear it |
| POST | `/api/admin/reconcile` | ADMIN | Run the ledger reconciliation now |
| POST | `/api/ai/chat` | logged in (10/min) | *ai-assistant:* `{message}` → agent answer, the tool calls it made, the docs it used |
| GET | `/api/ai/explain/{id}` | owner or ADMIN | *ai-assistant:* the payment in plain words (fine-tuned model if installed) |
| GET | `/api/ai/docs/search?q=` | logged in | *ai-assistant:* hybrid RAG search over the docs |
| POST | `/api/ai/admin/reindex` | ADMIN | *ai-assistant:* re-sync the document index |
| GET | `/api/ai/health` | anyone | *ai-assistant:* database, Ollama, installed models, index size |
| WS | `/ws` (STOMP) | JWT in `CONNECT` | *notification-service:* `/user/queue/payments` (own), `/topic/ledger` (ADMIN) |

The gateway routes each path to its service; the browser sees one origin. Every
payment-service response carries `X-Served-By` (which replica) and `X-Request-ID`.

Errors are JSON: `{"error": "forbidden", "message": "..."}`. Status codes: 400 invalid input,
401 not logged in / token expired or revoked, 403 role not allowed, 404 not found or not yours,
429 rate limited (with `Retry-After`).

### Request format for `/api/bridge/ingest`

```http
POST /api/bridge/ingest
Content-Type: application/json
X-Bridge-Node-Id: phone-bridge-42
X-Hop-Count: 3

{
  "packetId": "550e8400-e29b-41d4-a716-446655440000",
  "ttl": 2,
  "createdAt": 1730000000000,
  "ciphertext": "base64-encoded-RSA-and-AES-blob"
}
```

Response (queue mode: **202 Accepted**; sync mode: 200 with the final outcome):
```json
{
  "outcome": "ACCEPTED",
  "packetHash": "a3f8c9...",
  "reason": null,
  "transactionId": 42
}
```

| `outcome` | Meaning | Bridge should retry? |
|---|---|---|
| `ACCEPTED` | Recorded and queued; the result is pushed to sender and receiver | No |
| `SETTLED` | Money moved (sync mode) | No |
| `REJECTED` | Valid packet, refused by a business rule; `reason` says which | No |
| `DUPLICATE_DROPPED` | Already processed | No |
| `INVALID` | Tampered, malformed or stale; `reason` says which | No |
| `ERROR` | Temporary server problem | Yes, later |

A request without a `ciphertext` is refused with HTTP 400.

---

## Tests

Run all tests:
```
mvnw.cmd test
```

226 tests: 98 across the three Java services (payment-service 77, mesh-simulator 16, notification-service 5), 54 in the Python ai-assistant (`cd services/ai-assistant && pytest`) and 74 in the React web app (`cd frontend && npm test`), plus 11 Playwright browser tests that drive the real app against the full stack with an axe accessibility scan (`npm run e2e`), a 7-scenario evaluation of the AI agent against the real model ([docs/ai.md](docs/ai.md)), a k6 load test ([docs/load-testing.md](docs/load-testing.md)) and a Kubernetes deploy in CI. `PostgresIntegrationTest`, `RedisIntegrationTest` and `RabbitIntegrationTest` run against real PostgreSQL 17, Redis 8 and RabbitMQ 4 containers via Testcontainers (skipped if Docker isn't running); the rest use H2 and in-memory stores. Every push runs them all on GitHub Actions ([docs/ci-cd.md](docs/ci-cd.md)). Highlights:

- **`singlePacketDeliveredByThreeBridgesSettlesExactlyOnce`** — the headline test. Three threads, one packet, simultaneous delivery. Asserts exactly one `SETTLED`, two `DUPLICATE_DROPPED`, and that the sender's balance changed by exactly the amount once.
- **`tamperedCiphertextIsRejected`** / **`tamperedPacketIsStoredAsFailed`** — flip a byte in the ciphertext; the result is `INVALID` and a `RECEIVED → FAILED` row with nothing from the packet stored.
- **`insufficientFundsIsReportedAsRejected`** — the bridge is told `REJECTED (insufficient_funds)` and no money moves.
- **`replayAfterCacheLossIsStillDropped`** — wipe the in-memory cache (as a restart would); the database still recognises the packet.
- **`temporaryFailureCanBeRetried`** — settlement fails once with a database error; the retry resumes the same row and settles exactly once.
- **`stalePacketIsFailedAfterDecryption`**, **`malformedVpaIsFailedBeforeAnythingIsStored`**, **`unknownReceiverIsRejected`**, **`amountAboveUpiLimitIsRejected`**.
- **`TransactionStatusTest`** — every allowed and forbidden state transition.
- **`ServerKeyHolderTest`** — the keypair is identical after a restart.
- **`concurrentPaymentsFromSameSenderAllSettle`** — concurrent payments from one sender all settle; no payment is lost.
- **`hotAccountsUnderConcurrencyAllSettleWithoutDeadlock`** — 40 simultaneous payments among 4 accounts in both directions on real PostgreSQL: all settle, no deadlock, total money unchanged. Written after the load test exposed lost payments under optimistic locking.
- **`MetricsTest`** — payment outcomes move the Prometheus counters, and `/actuator/prometheus` exports them.
- **`RabbitIntegrationTest`** — accepted then settled by a worker; tampered packet fails in the background; 30-payment burst; poison message → dead-letter queue; the outbox relay publishes what the immediate publish missed.
- **`WebSocketTest`** (notification-service) — sender, receiver and admin get the live event, an unrelated user does not; no token or a revoked one → refused; a user cannot subscribe to the admin feed.
- **`RabbitEventsIntegrationTest`** (notification-service) — a message exactly as payment-service publishes it, on a real RabbitMQ, reaches the receiver's browser: the contract between the two services.
- **`PhoneCryptoTest`** (mesh-simulator) — packets the phone encrypts decrypt with payment-service's exact steps and field names: the other contract.
- **`MeshControllerTest`**, **`BankClientTest`** (mesh-simulator) — inject → gossip → upload with the user's token forwarded; TTL stops gossip; bank down → 502; 429/401 from the bank reported per packet.
- **`AbandonedPaymentSweeperTest`** — a payment stuck unfinished with nothing to retry it is closed as FAILED, once.
- **`ReconciliationTest`** — balances agree with the ledger; money added outside the ledger is detected.
- **`SecurityTest`** — forged tokens, logout revocation, paying from someone else's account (403), probing others' transactions (404), admin-only endpoints.
- **`wrongPinsLockTheAccountUntilAdminUnlocks`**, **`settlementEvictsCachedBalances`**, **`fourthLoginAttemptInAMinuteIsRateLimited`**.
- **Playwright** (`frontend/e2e/`) — sign in through the form; a payment crosses the mesh and settles while the receiver, in a second browser, gets the live notification; a wrong PIN is refused; history filters survive a reload; users cannot open admin pages; the ledger check passes; the theme is remembered; no serious accessibility issue on any page.
- **`RedisIntegrationTest`** — `SET NX EX` claims, 3 bridges at once through Redis, token bucket script, revoked-token TTL, cached JSON without the PIN hash.

---

## What's NOT real (and what would change for production)

This is a teaching demo. To make it production-grade you'd swap these things:

| What's in the demo | What it would be in production |
|---|---|
| Single PostgreSQL container | Managed PostgreSQL with replicas and backups |
| Single Redis instance | Redis with replication / Sentinel or a managed Redis |
| RSA keypair in a local `./keys` folder | Private key in HSM (AWS KMS, HashiCorp Vault). Public key cached on devices. |
| Server-side `DemoService.createPacket()` | Same code running on Android, in a Kotlin port |
| Software-simulated mesh (`MeshSimulatorService`) | Real BLE GATT or Wi-Fi Direct between phones |
| One settlement service that owns the ledger | Integration with NPCI / a real bank core |
| Bridges authenticate with a user JWT | Device attestation + signed bridge-node certificates |
| Demo accounts, logins and PINs seeded by Flyway | Real KYC'd users; PIN verified by the issuing bank, not by us |
| Per-user / per-IP token-bucket rate limits | Plus per-sender velocity checks and fraud scoring |
| JSON logs to stdout; Prometheus alerts listed in its UI | Logs shipped to a SIEM; Alertmanager pages on-call |

The cryptography and idempotency code is essentially production-shaped. The infrastructure around it is what changes.

---

## Honest limitations of the concept

I want this README to be useful to you when someone reviews the project, so let's be straight about what this design **does not** solve. These are not implementation bugs — they're inherent to "no internet, anywhere in the chain":

1. **The receiver has no way to verify the sender has the funds.** When sender hands receiver a phone showing "₹500 sent," it's an IOU, not a settled payment. If the sender's account is empty when the packet finally reaches the backend, the settlement will be `REJECTED` and the receiver is out ₹500 with no recourse. *This is why real offline UPI (UPI Lite) uses a pre-funded hardware-backed wallet* — to give cryptographic proof of available funds offline.
2. **A malicious sender can double-spend offline.** With ₹500 in their account, they could send a packet to Bob in basement A, walk to basement B, and send another ₹500 to Carol. Whichever packet hits the backend first wins; the other gets `REJECTED`. Same root cause as #1.
3. **Bluetooth in real life is hard.** Background BLE on Android is heavily throttled since Android 8. iOS peripheral mode is locked down. Two strangers' phones reliably forming a GATT connection while the apps aren't actively open is genuinely difficult and a lot of energy. This demo skips that problem entirely by simulating the mesh.
4. **Privacy / liability.** A stranger carries your encrypted transaction packet on their phone. They can't read it, but its existence is metadata. In a real deployment you'd want to think about regulatory disclosures and what happens if a device is seized.

For a college / portfolio project: name the concept honestly as **"mesh-routed deferred settlement"** rather than "real-time offline UPI," and you'll have a much stronger pitch. The cryptography and idempotency work here is real engineering and worth showing off.

---

## Troubleshooting

**`java: command not found`** — Install JDK 21. On Windows, `winget install EclipseAdoptium.Temurin.21.JDK` or download from adoptium.net.

**Port 8080 already in use** — Docker: start with `APP_PORT=8088`. From source: change `server.port` in `application.properties`.

**Live updates don't arrive, but payments settle** — check `docker compose --profile app ps notification-service`; pages still load fresh data when opened, and the top bar shows **Offline** instead of **Live**.

**`Connection to localhost:5434 refused`** / **`Unable to connect to Redis`** — the containers aren't running. Start Docker Desktop, then `docker compose up -d`.

**Login says "Too many requests"** — the login limit is 5 attempts per minute per IP. Wait a minute.

**The web app keeps returning to the login screen** — your token expired (60 minutes) or the server's `JWT_SECRET` changed. Log in again.

**Port 5434 already in use** — Change the left side of `"127.0.0.1:5434:5432"` in `docker-compose.yml`, and set `DB_URL=jdbc:postgresql://localhost:<port>/upimesh` before starting the app.

**First `mvnw.cmd` run hangs for a long time** — It's downloading Maven (~10 MB) then dependencies (~80 MB). Give it 2–3 minutes on a normal connection. After that, startup is ~5 seconds.

**`mvnw.cmd : The term 'mvnw.cmd' is not recognized`** — On PowerShell you need to prefix with `.\`: `.\mvnw.cmd spring-boot:run`.

**Tests fail intermittently** — The concurrency test is timing-sensitive. If it ever flakes, run it 3x; if it consistently fails on your hardware, file the actual failure output.

---

## License

[MIT](LICENSE). Security reports: see [SECURITY.md](SECURITY.md).
