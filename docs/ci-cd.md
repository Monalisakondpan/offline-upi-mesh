# CI/CD

`.github/workflows/ci.yml` runs on every push and pull request (free and unlimited on
public repositories).

```
push / PR
   │
   ▼
 test ×3 (matrix)  ─┐
 test-ai (Python)   ├────────────┬──────────────────────────────┬──────────────────────────────┐
 test-web (React)  ─┘            │                              │                              │
                                 ▼                              ▼                              ▼
 mvnw verify, pytest,           image ×5                        smoke                          kubernetes
 npm lint/types/vitest:         • payment, mesh, notifications, • docker compose: gateway,     • kubeconform: every
  • real PG/Redis/Rabbit          ai-assistant, web               web, 2× API, worker, mesh,     manifest vs the K8s
    (Testcontainers)            • push to ghcr.io                 2× notifications               schemas
  • coverage gates:               (main only)                   • 401s from every service      • kind cluster
    Java ≥ 70 %, Python ≥ 80 %, • Trivy CVE scan                • one payment end to end       • k8s/deploy.sh
    web ≥ 85 % lines                                            • both API replicas answer     • a payment settles
                                                                • Playwright: real Chromium      through the gateway
                                                                  drives the web app + axe       Service; web app served
                                                                • k6: 20 payments/s for 30 s   • HPAs + metrics-server
```

| Stage | What it proves |
|---|---|
| **test** | Each service is correct on its own: unit tests, integration tests on the real engines, contract tests between services, and the coverage gate. |
| **image** | Each Java service packages with the same `Dockerfile`; the web app is built by Node and served by unprivileged NGINX (`frontend/Dockerfile`). On `main` the images are published as `ghcr.io/<owner>/offline-upi-mesh/<service>:latest` and `:<git-sha>`. |
| **smoke** | The *assembled system* works through the gateway: routing, auth in every service, load balancing, and payments settling under load. **Playwright** then drives the real web app in Chromium: sign in, send a payment across the mesh until it settles, the receiver's live notification, a wrong PIN refused, history filters, admin pages, theme, and an **axe** accessibility scan of each page (fails on any serious or critical issue). |
| **kubernetes** | The manifests are valid and actually run: the whole system comes up on a real Kubernetes cluster and settles a payment. |
| **test-ai** | The Python ai-assistant: 54 tests (agent loop with a scripted model, the user-token security rules, API, MCP server with a real MCP client, RAG on a real pgvector via Testcontainers), coverage gate 80% (currently 91%). |
| **test-web** | The React app: oxlint, TypeScript strict type check (app, config and browser tests), 74 component tests in jsdom with a coverage floor of 85 % of lines (currently 93 %), and the production build. |
| **finetune-smoke** | The fine-tuning code still works: dataset, scoring, LoRA training, evaluation and merge run with a tiny random model on CPU. The real training runs on a Colab GPU. |

The smoke stage also checks the AI service without any model on the runner: health
reports `ollama: false`, document search falls back to keyword mode and still finds the
right page, and a chat request gets a clean `503 model_unavailable` instead of hanging.

Docker layer caching (`type=gha`) and the Maven cache keep repeat runs fast.
`concurrency` cancels an older run when you push again to the same branch.

## Container image

- **Two stages**: Maven + JDK (859 MB) compiles; only a **JRE on Alpine** plus the app ships (440 MB as Docker Desktop reports it).
- **Layered jar**: dependencies, Spring Boot loader and app classes are separate
  Docker layers. A code change re-ships only the small app layer.
- Runs as **non-root** uid 10001 (fixed, so Kubernetes can verify it); `-XX:MaxRAMPercentage=75` sizes the heap from the
  container's memory limit; `ExitOnOutOfMemoryError` lets Docker restart it cleanly.
- `HEALTHCHECK` on `/actuator/health/liveness`.
- The Maven step retries up to 3 times: a download from Maven Central occasionally fails on CI
  machines, and a retry only fetches what is missing (the rest is in the build cache).
  `k8s/deploy.sh` likewise retries a failed image build once, showing the full log.

The **web** image is also two stages: Node builds the static files, and only those plus
NGINX ship (116 MB as Docker Desktop reports it, against 440 MB for a Java service). It runs as uid 101 on a read-only filesystem, sends a strict
Content-Security-Policy (scripts only from its own origin), caches the hashed files in
`/assets/` for a year and `index.html` never, and answers any unknown path with
`index.html` so client-side routes survive a reload.

## Supply chain

- **Dependabot** (`.github/dependabot.yml`) opens weekly PRs for Maven, Docker
  base images and GitHub Actions; each PR runs the whole pipeline.
- **Trivy** scans the image for known CVEs (HIGH/CRITICAL, fixable) and uploads the
  results to the repository's Security tab. It reports but does not block, because
  base-image CVEs often have no fix yet.
- No secrets in the repo: `JWT_SECRET` comes from the environment; the RSA key
  lives in a Docker volume (`keys/` and `.env` are git-ignored).

## Deploy (CD)

The pipeline delivers tested, scanned images to a registry and proves on every
push that the Kubernetes manifests deploy. To run it yourself on Docker Desktop's
cluster: `./k8s/deploy.sh` ([kubernetes.md](kubernetes.md)). To deploy the
published images instead of local builds, point kustomize at them:
`cd k8s && kustomize edit set image upimesh/payment-service=ghcr.io/<owner>/offline-upi-mesh/payment-service:<sha>`.
