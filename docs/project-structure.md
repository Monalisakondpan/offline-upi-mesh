# Project structure

Where everything lives, folder by folder.

```
offline-upi-mesh/
├── pom.xml, src/                            payment-service (+ settlement-worker role): Spring Boot 3.5, Java 21
├── services/mesh-simulator/                 the simulated phones (own pom, own tests)
├── services/notification-service/           WebSocket live updates (own pom, own tests)
├── services/ai-assistant/                   Python FastAPI: RAG over docs/, tool-using agent, MCP server
├── finetune/                                QLoRA fine-tuning: dataset, training, evaluation, Colab notebook
├── frontend/                                React + TypeScript web app (Vite); Dockerfile + nginx/ for its image
│   ├── src/features/                        One folder per area: auth, pay, qr, profile, transactions, mesh, live, admin, assistant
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
