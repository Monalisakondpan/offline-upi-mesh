# UPI Mesh web app

React + TypeScript front end for the offline-payments demo.

| | |
|---|---|
| Stack | React 19, Vite, TypeScript (strict), React Router, TanStack Query (server cache), Zustand (session and theme), Tailwind CSS 4 |
| Tests | Vitest + Testing Library |
| Theme | Dark by default, light on toggle; colours in `src/index.css` checked for WCAG AA contrast |

## Run

Start the backend first (`docker compose --profile app up -d` from the repo root, served on port 8088), then:

```bash
npm install
npm run dev        # http://localhost:5180, proxies /api and /ws to localhost:8088
```

Set `BACKEND_URL` to proxy somewhere else, e.g. `BACKEND_URL=http://localhost:8090 npm run dev` for Kubernetes.

Demo logins: `alice` / `bob` / `carol` / `dave` with password `demo1234`, or `admin` / `admin1234`.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm test` | Unit and component tests |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | oxlint |
| `npm run build` | Production build into `dist/` |

## Layout

```
src/
  lib/          API client, query definitions, formatting, types
  store/        auth session (sessionStorage) and theme (localStorage)
  routes/       sign-in and role guards
  components/   layout shell and UI pieces
  features/     feature screens (auth, …)
  pages/        simple pages
```
