# Snip — Tiny URL Shortener

One backend, two clients, three orphan branches — assembled here as Git submodules.

```
snip-demo (main)
├── backend/    ← Bun server        (branch: backend)
├── frontend/   ← Angular 19        (branch: frontend)
├── cli/        ← Node CLI           (branch: cli)
├── bundle/     ← generated output   (branch: bundle)  ← do not edit
└── scripts/
    └── build-bundle.mjs  ← assembles bundle/
```

## Architecture

```
Browser / CLI
     │
     │  POST /api/links  { url }
     │  GET  /api/links
     │  GET  /:code          → 302 redirect
     ▼
  Bun server  (backend/server.js)
  in-memory Map, zero npm deps
```

## API contract

| Method | Path            | Body / Params      | Success | Error |
|--------|-----------------|--------------------|---------|-------|
| POST   | `/api/links`    | `{ "url": "…" }`  | 201 `{ code, url, shortUrl, hits, createdAt }` | 400 `{ error }` |
| GET    | `/api/links`    | —                  | 200 array of link objects | — |
| GET    | `/:code`        | —                  | 302 → original URL | 404 `{ error }` |

All responses include open CORS headers (`Access-Control-Allow-Origin: *`).

## Branch-per-layer layout

| Branch     | Contents                                                              |
|------------|-----------------------------------------------------------------------|
| `backend`  | `server.js`, `package.json`, `README.md`                             |
| `frontend` | Angular 19 app (`src/`, `angular.json`, …)                           |
| `cli`      | `cli.js`, wrappers (`snip`, `snip.cmd`, `snip.ps1`), `package.json`  |
| `bundle`   | Generated output — do not edit; produced by `scripts/build-bundle.mjs` |
| `main`     | `README.md`, `.gitmodules`, `scripts/` — no application source       |

Each branch is an **orphan** (no shared history). The `main` branch only stores
submodule pointers; it has no application code of its own.

## Cloning

```bash
# Always use --recurse-submodules — a plain clone leaves the
# backend/, frontend/, and cli/ folders empty.
git clone --recurse-submodules https://github.com/naomitanqx/ai-sdic-snip-demo.git
cd ai-sdic-snip-demo
```

If you already cloned without the flag:

```bash
git submodule update --init --recursive
```

## Running the stack

### 1 — Backend (Bun ≥ 1.0)

```bash
cd backend
bun run server.js
# Listening on :3000
```

Optional env vars:

| Variable                | Default                      |
|-------------------------|------------------------------|
| `PORT`                  | `3000`                       |
| `BASE_URL`              | `http://localhost:<PORT>`    |
| `RAILWAY_PUBLIC_DOMAIN` | (auto-derives `BASE_URL`)    |
| `PUBLIC_DIR`            | (serve static files)         |

### 2 — Frontend (Node ≥ 18 / Angular CLI 19)

```bash
cd frontend
npm install
npx @angular/cli@19 serve
# App at http://localhost:4200 — talks to http://localhost:3000
```

To build for production:

```bash
npx @angular/cli@19 build
# Output: dist/snip-frontend/browser/
```

Set the backend as `PUBLIC_DIR` to serve the Angular build from the same origin:

```bash
PUBLIC_DIR=../frontend/dist/snip-frontend/browser bun run server.js
```

### 3 — CLI (Node ≥ 18)

```bash
cd cli
npm install -g .   # registers the "snip" command globally
# or without installing:
node cli.js help
```

| Variable   | Default                  |
|------------|--------------------------|
| `SNIP_API` | `http://localhost:3000`  |

```bash
snip add https://example.com/very/long/path
# http://localhost:3000/aB3xZ9

snip ls
# CODE    HITS  URL
# ------  ----  --------------------------
# aB3xZ9     1  https://example.com/…

snip open aB3xZ9
# Opening: https://example.com/very/long/path
```

## Updating submodules

Work is done **inside** each submodule folder (on its own branch).
After pushing changes there, bump the pointer in the superproject:

```bash
# 1. commit and push the change in the submodule
cd backend
# … edit server.js …
git add server.js
git commit -m "fix: handle malformed URLs"
git push

# 2. back in the superproject, update the recorded commit and push
cd ..
git submodule update --remote backend   # fetch latest commit on the tracked branch
git add backend
git commit -m "chore: bump backend submodule"
git push
```

To pull the latest tips of **all** submodules at once:

```bash
git submodule update --remote
git add .
git commit -m "chore: bump all submodules"
git push
```

## Bundle build

The `bundle` branch is **generated output** — never edit it by hand.

```bash
# Rebuild bundle from the current branch tips (local only):
node scripts/build-bundle.mjs

# Rebuild and push bundle + main:
node scripts/build-bundle.mjs --push
```

The script (`scripts/build-bundle.mjs`):
1. Updates `backend`, `frontend`, and `cli` submodules to their remote branch tips
2. Runs `npm install` + `ng build` in `frontend/`
3. Copies `server.js`, `cli.js`, and the Angular build into `bundle/`
4. Writes `bundle/.env` (`PUBLIC_DIR=./public`), `bundle/package.json`, `Dockerfile`, `.dockerignore`, and `railway.json`
5. Commits inside `bundle/` and bumps the superproject pointer — both guarded against empty commits (safe no-op when nothing changed)
6. Pushes `bundle` branch + `main` only when run with `--push`

The resulting `bundle/` can be deployed as-is with `bun start`, via Docker, or on Railway.
