# Local setup

How to run the app, the local backend and the coach service on a development machine. Commands and their
verification status: [CONTRIBUTING.md](../../CONTRIBUTING.md#commands-verified-against-this-repository-on-2026-11-25).

## Prerequisites (versions observed 2026-11-25)

| Tool | Observed | Used for |
| --- | --- | --- |
| Node.js / npm | 24.13.0 / 11.12.1 | `app/` (Expo SDK 58), API tests |
| Docker Desktop | 28.0.4 | local Supabase stack |
| Supabase CLI | 2.75.0 | `supabase start`, migrations, pgTAP |
| Python | 3.12.7 | `services/coach-api` (venv) |
| Android Studio + JDK 17 | emulator `Medium_Phone_API_36.1` | development build (blocked on this Windows machine, O-13) |

iOS builds need macOS or EAS Build (O-06, not verified).

## Env files

Real `.env*` files are gitignored; copy the templates and fill values from `supabase status -o env`.

| Template | Copy to | Contains |
| --- | --- | --- |
| [app/.env.example](../../app/.env.example) | `app/.env` | `EXPO_PUBLIC_*` only (bundled into the app): Supabase URL, anon key, coach URL. Android emulator: `http://10.0.2.2:54321`. |
| [.env.example](../../.env.example) | shell env of the coach service | server-only: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `OPENAI_API_KEY`, `OPENAI_MODEL`, `COACH_*` limits. Never prefix these `EXPO_PUBLIC_` or put them under `app/`. |

## 1. Local Supabase (repo root, Docker running)

```bash
supabase start                      # first run pulls images
bash scripts/supabase-ready.sh      # probes REST + Storage through Kong; restarts Kong once on 502
supabase status -o env              # API_URL, ANON_KEY, SERVICE_ROLE_KEY (local only)
```

Mailpit (sign-up confirmation emails): http://127.0.0.1:54324. Studio: http://127.0.0.1:54323.

After adding a migration: `supabase migration up --local` (keeps data). To rebuild from scratch:
`supabase db reset --local` (local only, deletes local data), then run `bash scripts/supabase-ready.sh` — the reset
recreates the storage/auth/realtime containers with new IPs and Kong can keep the old ones (502 until restarted).

Backend checks: `supabase test db`, `supabase db lint --local --level warning`, and
`set -a; eval "$(supabase status -o env)"; set +a; node --test supabase/tests/api/*.test.mjs`.

## 2. App (from `app/`)

```bash
npm install
npm run typecheck && npm run lint && npm test
npm run test:integration            # needs the local stack and its env exported (see above)
npm run android                     # development build; fails on this Windows machine (O-13)
npx expo start                      # serves JS to an installed development build
```

Add dependencies with `npx expo install <package>`. Device smoke flows: [app/maestro/README.md](../../app/maestro/README.md).

### Install on a fresh clone (Windows)

`npm ci` tries to compile better-sqlite3 13.2.0 (test-only dev dependency): the lockfile does not keep the
package's `gypfile: false`, so npm adds the default `node-gyp rebuild`, which fails on Windows without the Visual
Studio C++ toolset. Install with `npm ci --ignore-scripts` instead; better-sqlite3, esbuild and @parcel/watcher use
their bundled binaries. Check the SQLite binary loads:
`node -e "const D=require('better-sqlite3');console.log(new D(':memory:').prepare('select sqlite_version() v').get().v)"`.
Observed 2026-12-03 on a fresh clone at `fa10d8b` (Node 24.19.0, npm 11.17.0): `npm ci` failed in
`node-gyp rebuild`; `npm ci --ignore-scripts` installed, the check printed `3.54.1`, then `npm run typecheck`
(0 errors), `npm run lint` (clean) and `npm test` (38 suites passed, 1 skipped; 330 tests passed, 11 skipped)
passed as-is. Same better-sqlite3 version on `main`; a proper fix is tracked separately.

### Do not keep the repo inside OneDrive

Node 24 reports OneDrive cloud files (reparse points) as symbolic links when it lists folders. Jest's test discovery,
Expo's typed-route generation and Metro's file crawler then skip them. Observed 2026-12-02 in a OneDrive folder
(Node 24.19.0): `npm test` found only 5 suites / 80 tests, `npm run typecheck` reported 49 typed-route errors
(TS2322/TS2345), and the web bundle returned 404 (`Unable to resolve ./node_modules/expo-router/entry`). The same
branch passes all of them in a folder outside OneDrive (above). Clone to a local path such as `C:/dev/`.

## 2b. Web (browser)

The same app runs in a browser with the same screens, contracts and backend. Local training data and the outbox
live in a per-account SQLite database (expo-sqlite on wa-sqlite/OPFS in the browser), so browser storage of this
origin (`http://localhost:8081`) holds the training data; clearing site data discards unsynced changes.

Requirements: local Supabase running (section 1), Node as above, a Chromium-based browser or Firefox with
`SharedArrayBuffer` support. The browser must reach the backend at `127.0.0.1`, not the emulator alias `10.0.2.2`.
Shell variables override `app/.env.local`, so set the URLs for the web server only:

```bash
# Git Bash / macOS / Linux, from app/
EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 EXPO_PUBLIC_COACH_API_URL=http://127.0.0.1:8010   npx expo start --web --port 8081
```

```powershell
# PowerShell, from app/
$env:EXPO_PUBLIC_SUPABASE_URL='http://127.0.0.1:54321'; $env:EXPO_PUBLIC_COACH_API_URL='http://127.0.0.1:8010'
npx expo start --web --port 8081
```

Open http://localhost:8081 (use `localhost`: it is the origin allowed for auth redirects in
`supabase/config.toml` and for coach CORS). Sign-up confirmation and password-reset emails are in Mailpit
(http://127.0.0.1:54324); their links return to `http://localhost:8081/auth/callback`. Changing
`additional_redirect_urls` needs `supabase stop && supabase start`.

Coach service for the browser (section 3) needs the web origin allowed; any free port works if the app's
`EXPO_PUBLIC_COACH_API_URL` matches (8010 here because 8000/8001 were taken on the test machine):

```bash
COACH_CORS_ORIGINS=http://localhost:8081 SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_ANON_KEY=<local anon key>   .venv/Scripts/python -m uvicorn coach_api.main:app_factory --factory --host 127.0.0.1 --port 8010
```

Web-specific notes:

- The dev server sends `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: credentialless`
  on every response (`app/metro.config.js`); expo-sqlite needs them for `SharedArrayBuffer`. A deployed web build
  must send the same headers from its host. Without them the app shows "This page cannot use offline storage …".
  Check: `curl -sI http://localhost:8081/ | grep -i cross-origin` must print both headers (also for `/`).
- One tab per account: the local database is held by one tab (OPFS exclusive access). A second tab of the same
  browser profile shows "Open in another tab" with Retry until the first tab is closed.
- Session tokens are kept in this origin's `localStorage` (no keychain in browsers); see D-35.

## 3. Coach service (`services/coach-api`)

```bash
cd services/coach-api
python -m venv .venv
.venv/Scripts/python -m pip install -e ".[dev]"    # Windows; .venv/bin/python elsewhere
.venv/Scripts/python -m pytest -q
.venv/Scripts/python -m uvicorn coach_api.main:app_factory --factory --host 127.0.0.1 --port 8000
```

Without `OPENAI_API_KEY`/`OPENAI_MODEL` (O-08) the service answers `503 coach_unavailable`; manual training
features do not depend on it. Details: [services/coach-api/README.md](../../services/coach-api/README.md).

## Hosted configuration: not done

No hosted Supabase project exists (O-14) and the coach service has no hosting (O-09; Cloudflare Containers config ready, [RELEASE.md §9](RELEASE.md)). Nothing in this repo has been
applied remotely; `supabase link` / `supabase db push` and deployments need explicit user approval.
