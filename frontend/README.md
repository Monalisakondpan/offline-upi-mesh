# UPI Mesh web app

React + TypeScript front end for the offline-payments demo.

| | |
|---|---|
| Stack | React 19, Vite, TypeScript (strict), React Router, TanStack Query (server cache), Zustand (session and theme), Tailwind CSS 4 |
| Tests | Vitest + Testing Library (components), Playwright + axe (browser, against the full stack) |
| Theme | Dark by default, light on toggle; colours in `src/index.css` checked for WCAG AA contrast |

## Run

Start the backend first (`docker compose --profile app up -d` from the repo root, served on port 8088), then:

```bash
npm install
npm run dev        # http://localhost:5180, proxies /api and /ws to localhost:8088
```

Set `BACKEND_URL` to proxy somewhere else, e.g. `BACKEND_URL=http://localhost:8090 npm run dev` for Kubernetes.

Demo logins: `alice` / `bob` / `carol` / `dave` with password `demo1234`, or `admin` / `admin1234`.

Or create your own account at `/signup` (the link is on the login page): the form checks what you type, then calls `POST /api/auth/register` and signs you in. Your own account can change its password and UPI PIN on the Profile page (click your name in the top bar); the shared demo logins can't.

Scan to pay: Home shows your UPI QR code (`upi://pay?pa=…`, the format every UPI app uses), optionally asking for an amount. On Send, **Scan QR** reads a code with the camera or from an uploaded picture, in the browser (jsQR, loaded only when the scanner opens).

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm test` | Unit and component tests |
| `npm run typecheck` | TypeScript check (app, config, browser tests) |
| `npm run lint` | oxlint |
| `npm run test:coverage` | Tests with a coverage report in `coverage/` (fails below 85 % of lines) |
| `npm run e2e` | Browser tests against the running stack (`BASE_URL`, default http://localhost:8088). First time: `npx playwright install chromium` |
| `npm run screenshots` | Refreshes the README pictures in `../docs/images/`, and records `test-results/demo/demo.webm`. Turn that into `docs/images/demo.gif` with ffmpeg (`pip install imageio-ffmpeg` gives one): `-ss 0.8 -vf "fps=8,scale=880:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=bayer:bayer_scale=5"` |
| `npm run build` | Production build into `dist/` |

## Production image

`Dockerfile` builds the app with Node and serves `dist/` from unprivileged NGINX on port
8080 (`nginx/nginx.conf`): a strict Content-Security-Policy, hashed assets cached for a
year, `index.html` never cached, and every unknown path answered with `index.html` so
client-side routes survive a reload. The gateway sends every path outside `/api` and
`/ws` here.
| `npm run lint` | oxlint |
| `npm run build` | Production build into `dist/` |

## Layout

```
src/
  lib/          API client, query definitions, formatting, types
  store/        auth session (sessionStorage) and theme (localStorage)
  routes/       sign-in and role guards
  components/   layout shell and UI pieces
  features/     feature screens (auth, pay, qr, profile, …)
  pages/        simple pages
```
