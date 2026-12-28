# Offline UPI Mesh

[![CI](https://github.com/Monalisakondpan/offline-upi-mesh/actions/workflows/ci.yml/badge.svg)](https://github.com/Monalisakondpan/offline-upi-mesh/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Java 21](https://img.shields.io/badge/Java-21-orange)
![Spring Boot 3.5](https://img.shields.io/badge/Spring%20Boot-3.5-6db33f)
![React 19](https://img.shields.io/badge/React-19-61dafb)

**UPI payments that work without internet.** Your phone encrypts the payment, nearby phones
pass it along over Bluetooth, and the first phone that finds a signal delivers it to the bank,
which settles it exactly once.

The project covers the bank's backend (Spring Boot microservices), a React web app, a simulator
of the phone mesh, and an AI assistant, so the whole flow runs on one laptop without any
Bluetooth hardware.

![Demo: Alice signs in, sends Bob ₹500 across the mesh, opens the receipt, then the operator console](docs/images/demo.gif)

> A portfolio project. The money is demo money and nothing connects to a real bank.

## How it works

```
 Sender's phone          Strangers' phones             Bridge phone            Bank (this project)
 (no internet)           (Bluetooth gossip)            (finds 4G)
 ┌────────────┐  hop   ┌─────────┐  hop   ┌─────────┐  HTTPS  ┌──────────────────────────────┐
 │ encrypt    │ ─────► │ carries │ ─────► │ uploads │ ──────► │ drop duplicates → decrypt →  │
 │ payment    │        │ it,     │        │ every   │         │ check PIN and freshness →    │
 │ (RSA+AES)  │        │ can't   │        │ packet  │         │ move the money, once         │
 └────────────┘        │ read it │        └─────────┘         └──────────────────────────────┘
                       └─────────┘
```

1. **Private on strangers' phones.** Each payment is sealed with hybrid RSA-OAEP + AES-GCM
   encryption. Only the bank can read it, and changing a single bit makes it invalid.
2. **Paid exactly once.** Many phones may upload the same packet at the same moment. The bank
   claims each packet's hash atomically in Redis (`SET NX`), and a unique database key backs it
   up, so the sender is debited once.
3. **No replays.** A nonce and a timestamp inside the encrypted payload stop an old packet
   from being paid again.

Full walkthrough: [docs/how-it-works.md](docs/how-it-works.md).

## Features

| Area | What's in it |
|---|---|
| **Payments** | Encrypted mesh packets, idempotent settlement, a payment state machine with an audit trail, UPI PIN with lockout, ledger reconciliation, PDF receipts |
| **Backend** | 4 Spring Boot microservices behind an NGINX gateway (load balancing, rate limits), PostgreSQL with Flyway, Redis cache and rate limiter, RabbitMQ queue with a transactional outbox, dead letters and scheduled jobs |
| **Security** | JWT sign-in with USER and ADMIN roles, self-service sign-up, BCrypt passwords and PINs, token revocation on logout, password change that signs out other sessions, per-user and per-IP rate limits |
| **Web app** | React 19 + TypeScript: send money and watch it hop across the mesh, scan-to-pay with standard UPI QR codes, live notifications over WebSocket, history with search and receipts, a profile page (change password and PIN), an operator console with live charts, light and dark themes, accessible (axe-checked) |
| **AI** | A tool-using agent that answers questions about your own payments, RAG over the docs (pgvector, hybrid search), an MCP server, and a QLoRA fine-tuned model that explains payments. All free and local (Ollama) |
| **DevOps** | Docker Compose and Kubernetes (autoscaling, probes), a GitHub Actions pipeline (tests → images → vulnerability scan → full-stack and Kubernetes tests), Prometheus and Grafana with alerts |

## Results

Measured on a laptop. Each number links to how it was measured.

| | |
|---|---|
| **3,000 / 3,000** payments settled with 0 errors at 50 payments/s, upload p95 **49 ms** | [load testing](docs/load-testing.md) |
| **100 payments/s** with 0 failed payments, about 4× the throughput before the fixes the load tests led to | [load testing](docs/load-testing.md) |
| **~100× faster** key queries with composite indexes (24 ms → 0.24 ms on 500,000 rows) | [indexing](docs/indexing.md) |
| **0.48 → 1.00** accuracy after fine-tuning a 0.5B model, on 120 held-out payments | [AI](docs/ai.md) |
| **7 / 7** AI agent scenarios passed, including a prompt-injection check | [AI](docs/ai.md) |
| **267** automated tests, plus 15 browser tests run against the full stack | [tests](docs/testing.md) |

## Tech stack

| | |
|---|---|
| Backend | Java 21, Spring Boot 3.5, Spring Security, JPA, Flyway |
| Data | PostgreSQL 17 (+ pgvector), Redis 8, RabbitMQ 4 |
| Web | React 19, TypeScript, Vite, TanStack Query, Zustand, Tailwind CSS, Recharts |
| AI | Python, FastAPI, Ollama (Qwen2.5), RAG, MCP, QLoRA |
| Ops | Docker, Kubernetes, NGINX, GitHub Actions, Trivy, Prometheus, Grafana, k6 |
| Tests | JUnit 5, Testcontainers, Vitest, Testing Library, Playwright, pytest |

## Quick start

You need **Docker Desktop**. Nothing else has to be installed.

```bash
git clone https://github.com/Monalisakondpan/offline-upi-mesh.git
cd offline-upi-mesh
docker compose --profile app --profile monitoring up -d --build
```

Open **http://localhost:8080** (if that port is busy, start with `APP_PORT=8088`).

| Sign in as | Password | UPI PIN |
|---|---|---|
| `alice`, `bob`, `carol`, `dave` (users) | `demo1234` | `1234` |
| `admin` (operator) | `admin1234` | — |

Or click **Create an account** to get your own UPI ID with ₹5,000 of demo money.

For the AI features, install [Ollama](https://ollama.com) and run `ollama pull qwen2.5:3b` and
`ollama pull nomic-embed-text`. Everything else works without it.

Running from source, on Kubernetes, the dev server, tests and troubleshooting:
[docs/getting-started.md](docs/getting-started.md).

## Screenshots

| Send money: the packet hops phone to phone | Operator console: live activity by outcome |
|---|---|
| ![Send money](docs/images/send.png) | ![Admin overview](docs/images/admin-overview.png) |
| **History** with search and filters | **The mesh** (light theme) |
| ![History](docs/images/history.png) | ![Mesh](docs/images/mesh-light.png) |

## Documentation

| Read this | To learn |
|---|---|
| [Getting started](docs/getting-started.md) | Every way to run it, the tests, troubleshooting |
| [How it works](docs/how-it-works.md) | The demo step by step, the pipeline, the three hard problems, limitations |
| [System design](docs/system-design.md) | Services, data, scaling, failure modes |
| [Design decisions](docs/design-decisions.md) | The questions people ask, answered (why a queue, why RabbitMQ, ...) |
| [API reference](docs/api.md) | Every endpoint and who may call it |
| [Security](docs/security.md) | Auth, roles, PIN, rate limits, vulnerability scans |
| [Queues and jobs](docs/queues-and-jobs.md) | RabbitMQ, outbox, dead letters, background jobs, WebSocket |
| [AI](docs/ai.md) | Agent, RAG, MCP server, fine-tuning and its evaluation |
| [Kubernetes](docs/kubernetes.md) · [CI/CD](docs/ci-cd.md) · [Monitoring](docs/monitoring.md) | Deploying, the pipeline, metrics and alerts |
| [Indexing](docs/indexing.md) · [Load testing](docs/load-testing.md) · [Tests](docs/testing.md) | The measurements and what they found |
| [Payment rules](docs/payment-rules.md) · [Project structure](docs/project-structure.md) | Why a payment is rejected; where the code lives |

## Limitations

Offline, nobody can prove the sender still has the money, so a payment is a promise until it
reaches the bank. It can still be rejected then, and an offline sender could spend the same
balance twice (one payment gets rejected). Real offline UPI (UPI Lite) uses a pre-funded wallet
for this reason. The Bluetooth mesh is simulated. More in
[docs/how-it-works.md](docs/how-it-works.md#honest-limitations-of-the-concept).

## License

[MIT](LICENSE) © 2026 Monalisa Kondpan. Security reports: [SECURITY.md](SECURITY.md).
