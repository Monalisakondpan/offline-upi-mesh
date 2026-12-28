# Getting started

Every way to run the project, sign in, work on the web app and run the tests. The short version is in the [README](../README.md#quick-start).

## Prerequisites

- **JDK 21** installed and on PATH (or `JAVA_HOME` set). Check with `java -version`. Not needed for the all-in-Docker option below.
- **Docker Desktop** running (it hosts PostgreSQL and Redis). No Docker account needed.
- No Maven install needed (the wrapper handles it).

## Option A: everything in Docker (one command)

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
Stop with `docker compose --profile app --profile monitoring down`. See [docs/monitoring.md](monitoring.md).

## Option B: app from source, databases in Docker

### Start the database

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

## Option C: Kubernetes (Docker Desktop's cluster)

Enable Kubernetes in Docker Desktop (Settings → Kubernetes), then from Git Bash:

```bash
./k8s/deploy.sh          # build images, metrics-server, secrets, apply, wait
```

Open http://localhost:8090. Autoscaling, probes, and why each piece is there: [docs/kubernetes.md](kubernetes.md).

## Sign in

Open the web app (**http://localhost:8080** with Option A, **:8090** on Kubernetes). You'll get a login screen. Click one of the demo logins to fill it in:

| Login | Password | Role | UPI PIN |
|---|---|---|---|
| `alice`, `bob`, `carol`, `dave` | `demo1234` | USER: sends from their own account | `1234` |
| `admin` | `admin1234` | ADMIN: sees everything, unlocks PINs, resets the mesh | — |

Tip: open a second browser window (or a private window) to be logged in as two people at once.

Or make your own: the **Create an account** link on the login screen asks for a name, a username, a password and a 4-digit UPI PIN. You get `<username>@demo` with ₹5,000 of demo money and are signed in straight away. Sign-up is limited to 3 per minute per IP and 500 logins in total (`upi.signup.*` in `application.properties`; set `upi.signup.enabled=false` to turn it off).

## Stop the server

`Ctrl+C` in the terminal.

## The web app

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

## Run the tests

```cmd
mvnw.cmd verify
```

Runs payment-service's tests and the coverage gate (JaCoCo, at least 70% of lines). The other
services: `mvnw.cmd -f services/mesh-simulator/pom.xml verify` and the same for `services/notification-service`. Most tests use H2 in PostgreSQL mode with the same Flyway migrations. With Docker running, Testcontainers also starts a **real PostgreSQL 17 and Redis 8** for the integration tests. The report is at `target/site/jacoco/index.html`.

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
