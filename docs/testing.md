# Tests

What is tested, how to run it, and the tests worth reading first.

Run all tests:
```
mvnw.cmd test
```

267 tests: 115 across the three Java services (payment-service 88, mesh-simulator 19, notification-service 8), 55 in the Python ai-assistant (`cd services/ai-assistant && pytest`) and 97 in the React web app (`cd frontend && npm test`), plus 15 Playwright browser tests that drive the real app against the full stack with an axe accessibility scan (`npm run e2e`), a 7-scenario evaluation of the AI agent against the real model ([docs/ai.md](ai.md)), a k6 load test ([docs/load-testing.md](load-testing.md)) and a Kubernetes deploy in CI. `PostgresIntegrationTest`, `RedisIntegrationTest` and `RabbitIntegrationTest` run against real PostgreSQL 17, Redis 8 and RabbitMQ 4 containers via Testcontainers (skipped if Docker isn't running); the rest use H2 and in-memory stores. Every push runs them all on GitHub Actions ([docs/ci-cd.md](ci-cd.md)). Highlights:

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
- **`ProfileTest`** — changing the password signs out the other sessions (and the old token of this one) while the returned token works; a wrong, weak or unchanged password is refused; the new PIN is the one that pays; wrong current PINs count towards the lockout; the shared demo logins can't change anything.
- **`ReceiptTest`** — the payer gets a PDF whose text has the amount, parties, status and id; the payee and the admin can download it, anyone else gets 404; a refused payment's receipt says so.
- **`wrongPinsLockTheAccountUntilAdminUnlocks`**, **`settlementEvictsCachedBalances`**, **`fourthLoginAttemptInAMinuteIsRateLimited`**.
- **Playwright** (`frontend/e2e/`) — sign in through the form; a payment crosses the mesh and settles while the receiver, in a second browser, gets the live notification; a wrong PIN is refused; history filters survive a reload; Alice pays by uploading a screenshot of Bob's QR code (decoded for real); a receipt downloads as a PDF; a new user changes their PIN and password and the old token stops working; users cannot open admin pages; the ledger check passes; the theme is remembered; no serious accessibility issue on any page.
- **`RedisIntegrationTest`** — `SET NX EX` claims, 3 bridges at once through Redis, token bucket script, revoked-token TTL, cached JSON without the PIN hash.
