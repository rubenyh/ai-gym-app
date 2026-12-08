# Contributing to AI Gym App

Engineering guide for contributors. Product and technical requirements live only in
[`docs/`](docs/README.md); this file does not restate them. When this file and `docs/` disagree, `docs/` wins —
fix this file.

## Authoritative documents

| Need | Read |
| --- | --- |
| Index and decision-status vocabulary | [docs/README.md](docs/README.md) |
| Product scope, privacy, exclusions (authoritative) | [docs/product/PRODUCT.md](docs/product/PRODUCT.md) |
| Requirement IDs and acceptance criteria | [docs/product/REQUIREMENTS.md](docs/product/REQUIREMENTS.md) |
| Screens, navigation, flows | [docs/product/SCREENS_AND_FLOWS.md](docs/product/SCREENS_AND_FLOWS.md) |
| Stack and module boundaries | [docs/architecture/ARCHITECTURE.md](docs/architecture/ARCHITECTURE.md) |
| Entities, RLS, sync protocol | [docs/architecture/DATA_AND_SYNC.md](docs/architecture/DATA_AND_SYNC.md) |
| Coach graph, API, approval | [docs/architecture/AI_COACH.md](docs/architecture/AI_COACH.md) |
| XP, levels, PRs, weekly consistency | [docs/product/PROGRESS_AND_GAMIFICATION.md](docs/product/PROGRESS_AND_GAMIFICATION.md) |
| Ordered milestones and current blockers | [docs/planning/IMPLEMENTATION_PLAN.md](docs/planning/IMPLEMENTATION_PLAN.md) |
| Confirmed vs. default vs. open decisions | [docs/planning/DECISIONS.md](docs/planning/DECISIONS.md) |
| Expo SDK-specific rules (versioned docs, CNG, `expo install`) | [Expo SDK rules](#expo-sdk-rules) below |

Do not re-run product discovery or swap selected technologies without a concrete compatibility
reason recorded in `docs/planning/DECISIONS.md`. Never present an open dependency as resolved.

## Repository layout

```text
app/                 Expo SDK 58 app (the only mobile app — never create a second one)
  src/app/           Expo Router routes: thin wrappers only
  src/features/      auth, account, catalog, workouts, sync, progress, gamification, coach, community
  src/db/            per-account SQLite (Drizzle schema + migrations)
  src/services/      Supabase client, sync worker, coach client, query provider
  src/domain/        frozen shared contracts (docs/architecture/CONTRACTS.md)
  src/design/        tokens, motion, haptics, contrast check
  src/i18n/          es/en translations, device locale
  maestro/           device smoke flows (prepared, not executed)
  src/components/    shared UI and character wrappers
supabase/            Supabase CLI project: config.toml, migrations/, tests/database (pgTAP), tests/api
services/coach-api/  FastAPI + LangGraph coach service (Python 3.12, venv in .venv)
docs/                specifications
```

`app/` implements M0–M7 code paths (see [IMPLEMENTATION_PLAN.md](docs/planning/IMPLEMENTATION_PLAN.md#m2m7-status-2026-11-25)) plus a dev-only native verification route
(`/dev/verify`). Schema reference: [docs/database/DATA-DICTIONARY.md](docs/database/DATA-DICTIONARY.md),
[docs/database/DB-DIAGRAM.md](docs/database/DB-DIAGRAM.md). The earlier Flutter project was already removed from `app/`
in commit `fbc5047`; no Flutter migration remains.

## Commands (verified against this repository on 2026-11-25)

Package manager is **npm** (`app/package-lock.json`). Observed: Node 24.13.0, npm 11.12.1,
Supabase CLI 2.75.0 (3.4.0 available). Run app commands from `app/`.

| Purpose | Command | Status |
| --- | --- | --- |
| Install | `npm ci --ignore-scripts` (fresh clone) or `npm install` | lockfile present. Fresh clone 2026-12-03 (Node 24.19.0, npm 11.17.0): plain `npm ci` fails compiling better-sqlite3 without the VS C++ toolset; `--ignore-scripts` uses bundled binaries, then typecheck/lint/test pass as-is ([SETUP.md](docs/guides/SETUP.md#install-on-a-fresh-clone-windows)). **Do not keep the repo in OneDrive**: Node 24 sees its files as symlinks, `npm test` finds only 5 suites and `npm run typecheck` fails ([SETUP.md](docs/guides/SETUP.md#do-not-keep-the-repo-inside-onedrive)) |
| Add dependency | `npx expo install <package>` | required instead of `npm install <pkg>` for SDK-compatible versions |
| Typecheck | `npm run typecheck` | passes. Runs `expo customize tsconfig.json` first to generate gitignored `expo-env.d.ts` and typed-route types, then `tsc --noEmit`. |
| Lint | `npm run lint` | passes (ESLint 9 flat config, `eslint-config-expo`) |
| Unit tests | `npm test` | passes (jest-expo, React Native Testing Library 14) |
| App integration tests | `npm run test:integration` (local stack env exported, see API isolation row) | passes per [IMPLEMENTATION_PLAN.md](docs/planning/IMPLEMENTATION_PLAN.md) final checks; refuses non-local URLs |
| Diagnose deps | `npx expo-doctor` | 20/20 checks passed (downloads expo-doctor on demand) |
| Android dev build | `npm run android` (`expo run:android`) | **fails on this Windows machine** (path length, O-13); see [M0 status](docs/planning/IMPLEMENTATION_PLAN.md#m0-status-2026-11-25) |
| Dev server | `npx expo start` | serves the installed development build |
| Web app | `npx expo start --web --port 8081` with browser-reachable `EXPO_PUBLIC_*` URLs ([SETUP.md](docs/guides/SETUP.md#2b-web-browser)) | verified 2026-11-26 in the Orca browser against the local stack; see [web validation](docs/planning/IMPLEMENTATION_PLAN.md#web-build-and-browser-validation-2026-11-26) |
| iOS dev build | `npm run ios` | **not verified**: needs macOS or EAS Build (open O-06) |
| Web release export | `npx expo export -p web` (in `app/`) with `EXPO_PUBLIC_*` passed explicitly ([RELEASE.md](docs/guides/RELEASE.md)) | verified 2026-12-08 with the hosted Supabase values: `app/dist` (~15 MB, 141 files) with `_headers`/`_redirects` |
| Web hosting | `npx wrangler pages deploy <copy-of-dist> --project-name ai-gym-app-curso --branch main` (copy with `assets/node_modules` renamed, [RELEASE.md §3](docs/guides/RELEASE.md)) | verified 2026-12-08: https://ai-gym-app-curso.pages.dev, COOP/COEP on every route, sign-in and finishing a workout at 390 px, no console errors. Never run wrangler commands that build inside `app/` without checking `git status` and the bundle URL afterwards |
| Windows installer | `npm ci`, `node node_modules/electron/install.js`, `npm run dist:win` (in `desktop/`, after the web export) | verified 2026-12-08 with the hosted values: `desktop/release/AI-Gym-App-Setup-1.0.0-x64.exe` (126 MB, unsigned); installed per user, cross-origin isolated, sign-in and sync with the phone and the web |
| Android release APK | `npx eas-cli@latest build -p android --profile preview --no-wait --non-interactive` (in `app/`) | verified 2026-12-08: EAS project `@hiram024/ai-gym-app`, build `a10e249e` (~20–30 min on the free tier); installed on the Galaxy A25 without `adb reverse`, sign-up, workout, sync and cross-platform check pass. Rebuilt 2026-12-08 as build `5ff34858` (coach hidden, D-39; RELEASE.md §8) |
| Local backend | `supabase start` (repo root) | works with Docker Desktop running (local stack only) |
| Backend readiness | `bash scripts/supabase-ready.sh` (repo root) | probes REST + Storage via Kong; on 502 restarts Kong once (stale container IPs after `db reset`), bounded 10 × 1 s |
| Apply new migrations | `supabase migration up --local` | applies pending files without wiping data |
| Rebuild local DB | `supabase db reset --local` | applies `supabase/migrations/` from scratch; **local only** |
| DB permission tests | `supabase test db` | passes (pgTAP, `supabase/tests/database/`) |
| API isolation tests | `set -a; eval "$(supabase status -o env)"; set +a; node --test supabase/tests/api/*.test.mjs` | passes; refuses non-local URLs |
| DB lint | `supabase db lint --local --level warning` | no errors |
| DB types | `supabase gen types typescript --local --schema public > app/src/services/supabase/database.types.ts` | regenerate after each migration |
| Local SQLite migrations | `npm run db:generate` (in `app/`) | Drizzle; regenerate after editing `app/src/db/schema.ts`. `migrations.js` inlines the SQL, so restart a running dev server with `npx expo start --clear` or Metro keeps serving the old migration (seen 2026-12-07) |
| Catalog import | `node scripts/import-exercises.mjs <clone-of-exercises-dataset>` (in `app/`) | writes `assets/catalog/exercises.v1.json` (metadata only, pinned SHA in ATTRIBUTION.md) |
| Lottie build | `node scripts/build-lottie.mjs` (in `app/`) | writes `assets/lottie/*.json` from `src/design/tokens.ts` palette; run 2026-11-29, second run produces no diff |
| Sync end-to-end | `set -a; eval "$(supabase status -o env)"; set +a; npm run test:integration` (in `app/`) | passes, 11 tests; real engine + repositories vs local stack; refuses non-local URLs |
| Coach tests | `.venv/Scripts/python -m pytest -q` (in `services/coach-api/`, venv per [its README](services/coach-api/README.md)) | passes, 51 with local env exported (`set -a; eval "$(supabase status -o env)"; set +a`); without it the 5 integration tests skip. They use a scripted model and the local stack, no OpenAI key |

Full local setup (prerequisites, env files, stack, app, coach): [docs/guides/SETUP.md](docs/guides/SETUP.md).
Update this table when a command is added or its status changes. Never document a command you have
not run or confirmed exists.

## Architecture rules (non-negotiable)

- **Data ownership.** SQLite (expo-sqlite + Drizzle) is the durable source of training data. Zustand
  holds transient UI state only. TanStack Query handles remote social/coach requests and is never a
  second canonical training cache.
- **Atomic writes.** Every committed local training change and its outbox operation commit in one
  SQLite transaction, or neither does.
- **Sync is a protocol**, not a cache: stable UUID operation IDs, transactional server receipts,
  aggregate revisions, tombstones, ordered cursor pulls, recoverable conflicts (no silent
  last-write-wins on completed workouts). Supabase Realtime or query caches alone are not sync.
  See [DATA_AND_SYNC.md](docs/architecture/DATA_AND_SYNC.md#sync-protocol--implementation-default).
- **Offline first.** One active workout at a time. Manual routines and logging never depend on AI or
  the network. Saving a set never waits on a remote call or an animation.
- **Separate snapshots.** Plans (routines/programs), performed sessions, coach drafts, and published
  posts are distinct entities; editing one never silently rewrites another.
- **Coach approval.** A draft becomes active only through explicit user approval, applied once,
  checked against the base program revision (stale/repeated approvals rejected).
- **Rewards.** XP, levels, badges, PRs are deterministic, idempotent, and server-reconciled
  (`reward_events` unique key). Clients never submit XP totals. Missing workouts never punish the pet.
  All numeric rules live in one versioned config module, never in UI code.
- **Privacy is enforced by the backend.** RLS and private Storage buckets enforce ownership,
  approved follows, and blocks. Private stats/body weight/coach data never appear in profiles or
  posts. UI hiding is not security.
- **Navigation stays changeable.** Thin Expo Router routes; tab labels/order defined in one place;
  feature modules never depend on tab order.
- **Motion.** Rive for pet/coach characters (static fallback required), Lottie only for authored
  sequences, Reanimated for UI motion. Respect reduced motion. Animation projects game state; it never
  owns it.
- **Units and time.** Store canonical metric values (e.g. integer grams); units are display/input only.
  Freeze historical week boundaries and goals across timezone/goal changes.
- **Exercise media.** Dataset images/GIFs are an unresolved rights dependency. Import metadata only; do
  not commit or hotlink restricted media and never label it MIT.
- **No false guarantees.** Timers use persisted deadlines; background sync is opportunistic. Do not
  claim either runs while the OS suspends the app.

## Secrets

- Public mobile config: [`app/.env.example`](app/.env.example) (`EXPO_PUBLIC_*` only — bundled into the app).
- Server-only secrets: [`.env.example`](.env.example) (service-role key, OpenAI key, OAuth secrets).
- An OpenAI key, Supabase service-role/secret key, or OAuth secret must **never** be prefixed
  `EXPO_PUBLIC_`, placed under `app/`, logged, or committed. Real `.env*` files are gitignored.
- Do not log access tokens or raw profile/coach payloads.

## Testing priorities

Write meaningful tests for: offline recovery after force-close, duplicate/retried operations, lost
acknowledgements, account isolation, SQLite migration upgrades with pending outbox rows, reward
corrections (edit/delete/restore), follow/block/visibility permissions across two accounts, stale or
duplicate coach approval, and invalid model output. Coverage percentages are not a goal.

## Definition of done

1. Change traces to requirement IDs in [docs/product/REQUIREMENTS.md](docs/product/REQUIREMENTS.md) and a milestone in
   [docs/planning/IMPLEMENTATION_PLAN.md](docs/planning/IMPLEMENTATION_PLAN.md).
2. Typecheck and lint pass (or the failure is pre-existing and documented above).
3. Relevant tests added and passing; for backend permission changes, two-account tests via `supabase test db`.
4. No secrets or restricted media added; new env vars added to the right `.env.example`.
5. Docs updated when behavior, commands, or decisions change (`docs/planning/DECISIONS.md` for decisions).
6. Report states exactly what was run and what was not. Never claim untested behavior works.

## Needs explicit approval from the project owners

Applying migrations to a remote Supabase project (`supabase db push`, `supabase link`), purchasing services, deploying, `eas submit`/`eas update`, publishing, deleting user data or source
directories, installing third-party plugins, or destructive database resets of non-local
environments.

## Expo SDK rules

`app/` is an Expo / React Native app: prefer mobile-first patterns, performance and cross-platform behavior.

- Expo ships breaking changes every SDK release. Before touching an Expo, EAS or React Native API, check the
  `expo` major version in `app/package.json` and read the matching versioned docs
  (`https://docs.expo.dev/versions/v<major>.0.0/`).
- Add dependencies with `npx expo install <package>` (never `npm install <pkg>`), so versions match the SDK;
  `npx expo install --fix` repairs mismatches and `npx expo-doctor` diagnoses config issues.
- Navigation uses Expo Router. Every file in `src/app/` is a route and `_layout.tsx` files define navigators;
  keep components, hooks and utilities outside `src/app/`. Import `Link`, `router` and `useLocalSearchParams`
  from `expo-router`.
- `ios/` and `android/` are generated (Continuous Native Generation). Never edit them by hand; configure native
  behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules; after adding a library with native code, use a development
  build (`npx expo run:android|ios` or `eas build --profile development`).
- Run EAS as `npx eas-cli@latest <command>`. Cloud builds, `eas submit` and `eas update` need approval (see above).
- Run lint and typecheck before considering a change done.
