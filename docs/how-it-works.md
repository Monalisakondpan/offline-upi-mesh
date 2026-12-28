# How it works

The payment pipeline in detail: a guided walk through the demo, the architecture, the three hard problems (privacy on strangers' phones, duplicate uploads, replays) and what this design cannot do. Service boundaries, scaling and failure modes are in [system-design.md](system-design.md).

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

After two gossip rounds **all 5 phones hold a copy of the same packet**. In the real world several of them could reach the internet and upload it at the same moment. The bank must still pay only once.

To see duplicates being dropped in the app:

1. Send one payment with **Step by step** on, and stop after the first step.
2. On **Mesh**, click **Gossip round** twice.
3. Click **Bridge upload** twice. The second upload of the same packet is answered `DUPLICATE_DROPPED`, and no money moves again.

The simulator seeds a single bridge (`phone-bridge`, in `services/mesh-simulator/.../sim/MeshSimulator.java`). To exercise several bridges uploading *at the same instant*, run the test:
```cmd
mvnw.cmd test -Dtest=IdempotencyConcurrencyTest#singlePacketDeliveredByThreeBridgesSettlesExactlyOnce
```

This test creates one packet, fires 3 threads at `BridgeIngestionService.ingest()` simultaneously, and verifies that exactly one settles, two are dropped as duplicates, and the sender is debited exactly once.

## Architecture

**Services** (full design, trade-offs and failure modes: [docs/system-design.md](system-design.md)):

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

## What's NOT real (and what would change for production)

This is a teaching demo. To make it production-grade you'd swap these things:

| What's in the demo | What it would be in production |
|---|---|
| Single PostgreSQL container | Managed PostgreSQL with replicas and backups |
| Single Redis instance | Redis with replication / Sentinel or a managed Redis |
| RSA keypair in a local `./keys` folder | Private key in HSM (AWS KMS, HashiCorp Vault). Public key cached on devices. |
| Server-side `DemoService.createPacket()` | Same code running on Android, in a Kotlin port |
| Software-simulated mesh (`MeshSimulator`) | Real BLE GATT or Wi-Fi Direct between phones |
| One settlement service that owns the ledger | Integration with NPCI / a real bank core |
| Bridges authenticate with a user JWT | Device attestation + signed bridge-node certificates |
| Demo accounts, logins and PINs seeded by Flyway | Real KYC'd users; PIN verified by the issuing bank, not by us |
| Per-user / per-IP token-bucket rate limits | Plus per-sender velocity checks and fraud scoring |
| JSON logs to stdout; Prometheus alerts listed in its UI | Logs shipped to a SIEM; Alertmanager pages on-call |

The cryptography and idempotency code is essentially production-shaped. The infrastructure around it is what changes.

## Honest limitations of the concept

Let's be straight about what this design **does not** solve. These are not implementation bugs — they're inherent to "no internet, anywhere in the chain":

1. **The receiver has no way to verify the sender has the funds.** When sender hands receiver a phone showing "₹500 sent," it's an IOU, not a settled payment. If the sender's account is empty when the packet finally reaches the backend, the settlement will be `REJECTED` and the receiver is out ₹500 with no recourse. *This is why real offline UPI (UPI Lite) uses a pre-funded hardware-backed wallet* — to give cryptographic proof of available funds offline.
2. **A malicious sender can double-spend offline.** With ₹500 in their account, they could send a packet to Bob in basement A, walk to basement B, and send another ₹500 to Carol. Whichever packet hits the backend first wins; the other gets `REJECTED`. Same root cause as #1.
3. **Bluetooth in real life is hard.** Background BLE on Android is heavily throttled since Android 8. iOS peripheral mode is locked down. Two strangers' phones reliably forming a GATT connection while the apps aren't actively open is genuinely difficult and a lot of energy. This demo skips that problem entirely by simulating the mesh.
4. **Privacy / liability.** A stranger carries your encrypted transaction packet on their phone. They can't read it, but its existence is metadata. In a real deployment you'd want to think about regulatory disclosures and what happens if a device is seized.

For a college / portfolio project: name the concept honestly as **"mesh-routed deferred settlement"** rather than "real-time offline UPI," and you'll have a much stronger pitch. The cryptography and idempotency work here is real engineering and worth showing off.
