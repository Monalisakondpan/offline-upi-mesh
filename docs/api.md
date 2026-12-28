# API reference

Every HTTP endpoint behind the gateway, who may call it, and the format of a bridge upload.

All `/api/**` calls except login, sign-up and the server key need `Authorization: Bearer <token>`.

| Method | Path | Who | What it does |
|---|---|---|---|
| GET | `/` and any path outside `/api`, `/ws` | anyone | The web app (the `web` service; unknown paths get `index.html`) |
| POST | `/api/auth/login` | anyone (5/min per IP) | `{username, password}` → access token |
| POST | `/api/auth/register` | anyone (3/min per IP) | `{fullName, username, password, pin}` → opens `<username>@demo` with ₹5,000, returns an access token (201); 409 if the username is taken |
| POST | `/api/auth/logout` | logged in | Revokes the current token |
| GET | `/api/server-key` | anyone | Server's RSA public key + fingerprint |
| GET | `/api/me` | logged in | Who am I + my account (cached) |
| GET | `/api/me/profile` | logged in | Name, UPI ID, role, member since, and whether this login may change its password and PIN (the shared demo logins may not) |
| POST | `/api/me/password` | logged in (5/min) | `{currentPassword, newPassword}` → signs out every other session and returns a new token for this one; 400 `wrong_password`, 403 `demo_account` |
| POST | `/api/me/pin` | USER (5/min) | `{currentPin, newPin}`; a wrong current PIN counts towards the lockout: 400 `wrong_pin` (tries left in the message), 423 `pin_locked`, 403 `demo_account` |
| GET | `/api/directory` | logged in | Payees: VPA + name only |
| GET | `/api/accounts` | ADMIN | All accounts and balances |
| POST | `/api/admin/accounts/{vpa}/unlock-pin` | ADMIN | Clear a PIN lockout |
| GET | `/api/transactions` | logged in | USER: own latest 20 · ADMIN: everyone's |
| GET | `/api/transactions/search` | logged in | Filter and page: `status` (comma list), `direction` (ALL/SENT/RECEIVED), `q` (UPI ID part or id), `page`, `size` (max 50). USER: own only · ADMIN: everyone's |
| GET | `/api/transactions/{id}` | owner or ADMIN | One transaction with its state history (404 if not yours) |
| GET | `/api/transactions/{id}/receipt` | owner or ADMIN | The same transaction as a one-page PDF receipt (`upi-receipt-{id}.pdf`, OpenPDF); 404 if not yours |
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

## Request format for `/api/bridge/ingest`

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
