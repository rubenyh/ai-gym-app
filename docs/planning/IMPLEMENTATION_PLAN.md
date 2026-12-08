# Implementation plan

Derived from [DELIVERY_PLAN.md](DELIVERY_PLAN.md). Requirement IDs refer to [REQUIREMENTS.md](../product/REQUIREMENTS.md);
decision/blocker IDs (`O-xx`, `D-xx`) refer to [DECISIONS.md](DECISIONS.md). Status as of 2026-11-25 (M2–M7 summary: [M2–M7 status](#m2m7-status-2026-11-25)):
**M0**: code and automated checks done; Android build/device verification **pending** (O-13, see
[M0 status](#m0-status-2026-11-25)). **M1**: implemented and verified against the local Supabase stack; device
verification pending with M0 (see [M1 status](#m1-status-2026-11-25)).
**Web (2026-11-26)**: the app runs on Expo web and its main flows were tested in a browser against the local stack
([web validation](#web-build-and-browser-validation-2026-11-26)); native device checks stay with the user.

## Dependency graph

```text
M0 Toolchain & native spike
 └─ M1 Backend foundation, auth, local DB
     └─ M2 Catalog & manual training (offline)
         └─ M3 Sync engine
             ├─ M4 Progress & gamification
             ├─ M5 AI coach            (graph/API with mocked model may start after M1+M2)
             └─ M6 Social              (needs M4 summary data for post snapshots)
                 └─ M7 Polish & release gates  (needs M4, M5, M6)
```

M5 and M6 can proceed in parallel once M3 is done. Do not start social features before sync fixtures exist (M3).

---

## M2–M7 status (2026-11-25)

All DAG tasks T1–T12 are implemented, integrated and committed. **Nothing has run on a device** (O-13): every
device-dependent acceptance criterion below stays open.

| Milestone | Code | Automated verification | Device / external |
| --- | --- | --- | --- |
| M0 | done | app checks pass | Android/iOS build pending (O-13, O-06) |
| M1 | done; avatar upload + pending-changes sign-out warning added | pgTAP, API isolation | device checklist pending; Google untestable (O-07) |
| M2 | catalog (1324 pinned entries, no media), custom exercises, routines, programs, sessions, logger, rest deadline, history, save-as-routine | real-SQLite repository + migration-upgrade tests | force-close recovery on device pending |
| M3 | server aggregates + `sync_push`/`sync_pull`, client worker, conflicts UI, status screen | pgTAP 07, end-to-end `test:integration` (7) | foreground/reconnect triggers on device pending; hosted Supabase O-14 |
| M4 | metrics, PR rules, consistency, body weight, server rewards/badges/pet, Home/Progress/achievements, placeholder pet (Rive + static) | calc fixtures, pgTAP 08, reward-rules parity API test | final art O-03; Rive on device pending |
| M5 | coach service (LangGraph, one repair, limits), coach tables/RPCs, approval via sync, profile/request/review/approve UI | pytest 31 + gated end-to-end test, pgTAP 09, RNTL | live Gemini O-08; hosting O-09 |
| M6 | follows/blocks/posts/likes/comments, private photos, server-built snapshots, feed/search/profiles/post/copy/publish UI | pgTAP 10, API isolation, RNTL | photo picker/upload on device pending |
| M7 | route wiring, offline/error/retry states, a11y pass, root QueryProvider, Maestro flows | full suites below | Maestro flows never executed; NFR-01 profiling needs O-10 |

Final checks (2026-11-25, from a clean `supabase db reset --local`):

| Check | Result |
| --- | --- |
| `npm run typecheck`, `npm run lint` (app) | pass, 0 problems |
| `npm test` (app) | 19 suites / 113 tests pass; 1 integration suite skipped by design |
| `npm run test:integration` (app, local stack) | 7 / 7 pass |
| `supabase db lint --local --level warning` | no schema errors |
| `supabase test db` | 10 files / 180 assertions pass |
| `node --test supabase/tests/api/*.test.mjs` | 12 / 12 pass |
| coach `pytest` (local env exported) | 32 pass (31 unit/evaluation + 1 end-to-end) |
| Not run (per session rules) | native builds, `expo export`, `expo-doctor`, Maestro, live Gemini |

Known limits (recorded, not hidden): identity/preference edits are online-only (D-28); a pulled change failing
local validation is skipped with a visible error (D-29); history paging uses a strict `before` timestamp, so two
workouts finished in the same millisecond at a page boundary can be skipped; like counts are computed client-side.

**Next device checkpoint (single native build):** this build adds `expo-crypto`, `expo-image-picker` (photos
permission only), `@react-native-community/netinfo` to the M0/M1 natives. After O-13: `npm run android`, then run
the M0 and M1 checklists and `app/maestro/*.yaml` (see [app/maestro/README.md](../../app/maestro/README.md)).

## Web build and browser validation (2026-11-26)

The user moved validation to the browser and handles Android/iOS device checks. The app now runs on Expo web
from the same code (D-35, setup: [SETUP.md](../guides/SETUP.md#2b-web-browser)). Tested in the Orca embedded browser
(Chromium 150) against the local Supabase stack and the local coach service without Gemini credentials, with two
isolated browser profiles (Alice, Bob) and sequential sign-ins in one profile. Database state was checked with
`psql` in the local DB container, not inferred from the UI.

| Flow | Result |
| --- | --- |
| Sign-up → Mailpit confirmation link → callback → onboarding | pass (after fixes 1, 2, 8) |
| Sign-in, sign-out, password reset via email link → new password → signed in | pass |
| Catalog search + muscle/equipment filters; custom exercise create (synced) and isolation from another account | pass |
| Routine create/edit, program create + activate (server rows checked) | pass |
| Workout: add exercise, sets, complete, rest timer, finish, summary, server reward (100 XP) | pass (after fixes 3, 4, 5, 9) |
| Reload during workout and close/reopen tab: active workout, typed reps and rest deadline restored | pass |
| History edit (lb input stored as grams) and delete with server reward recalculation (200 → 100 XP) | pass (after fix 6) |
| Offline (browser offline emulation): log a workout, edit settings (unit, name, goal) → pending labels; reconnect → synced, server rows checked | pass |
| Pending-change sign-out: dialog (Sync now / Cancel / Discard); Sync now offline keeps the session with an error; Discard offline signs out and re-sign-in rehydrates server data | pass |
| Account switch in one browser: Bob sees none of Alice's routines/workouts/custom exercises; Alice's data returns | pass |
| Units: kg↔lb display and entry, body weight entry stored as grams | pass |
| Progress, records, weekly consistency, achievements | pass |
| Private profile: Bob cannot read Alice's post (UI and direct REST/Storage calls with Bob's token); follow request → accept → visible; public profile visible without follow | pass |
| Like, comment, copy-to-routine; block hides post and profile from the blocked user | pass |
| Photo publication: non-image bytes rejected before upload; PNG uploaded with detected type; offline publish → retry → one post, one object; double-click Publish → one post | pass |
| Coach without credentials: real API call (CORS) returns "coach is not configured" with retry | pass; live Gemini **not tested** (no credentials, O-08) |
| Rive on web (same `rating.riv`), static fallback offline, reduced motion → static (no canvas); page loads only from `localhost:8081` and `127.0.0.1:54321` (Rive wasm and its fallback served locally, 140fb72) | pass |
| Desktop 1289 px, phone 412 px (Pixel 9 emulation), 200 % zoom: no horizontal scroll, tabs and titles visible | pass (after fix 10) |
| Keyboard: Tab order through the logger, visible focus outline, Enter activates, Escape closes the picker and returns focus | pass |

Bugs found in the browser and fixed (native code paths marked † are shared, so they were native bugs too):

| # | Bug | Commit |
| --- | --- | --- |
| 1 | SSR (`web.output: server`) evaluated native-only modules; `openDatabaseSync` failed before the wasm worker loaded | `ccf777a` |
| 2 | Protected routes redirected web URLs to the bare `(auth)` group; the callback exchanged one code twice | `ccf777a` |
| 3 | † React Compiler cached `useLocalQuery` reads: saved sets/exercises appeared only after a reload | `102a3eb` |
| 4 | `Alert.alert` is a no-op on react-native-web: confirmations and save errors vanished; † guards redirected deep links while loading | `1e8a8d3` |
| 5 | † Committing reps remounted the set row and dropped the typed weight | `0dfee09` |
| 6 | † Save in history edit used a stale draft and lost the last edited field | `1b0b7db` |
| 7 | † Radios reported unchecked to assistive tech; toggle chips exposed no state on the web | `62ec230` |
| 8 | Reopening a used confirmation link left a signed-in user on an error page | `2ce69be` |
| 9 | † "Pending sync" line appearing on each write moved the Complete button mid-press (press lost) | `562e527` |
| 10 | Web top tab bar covered screen titles on phone widths; back buttons read "(tabs)" | `e879c5d` |

Also: coach API opt-in CORS (`fd32d43`), web auth redirect URL in local `config.toml` (`192fe79`).

Still **not verified** (native, awaiting the user): everything on Android/iOS devices — build, SecureStore,
native Rive, image picker, deep links `aigym://`, TalkBack/VoiceOver, large text, background/foreground sync,
force-close recovery, Maestro flows, set-save latency. Fixes marked † change shared code and need that device pass.

Remaining web limitations: training data lives in the browser's origin storage (clearing site data discards
unsynced changes; one active tab per account, see below); sessions in `localStorage`; Google sign-in untested (provider disabled, O-07); Rive logs its own console
error when the `.riv` cannot load offline (the static pet is shown); screen
readers on the web were checked through the accessibility tree only (no NVDA/JAWS/VoiceOver run); deployment
headers (COOP/COEP) and web hosting are not set up.

### Web reliability follow-up (2026-11-26)

| Check | Result |
| --- | --- |
| Regular Chrome 158 (headed, throwaway profile, driven over CDP): headers and `crossOriginIsolated` on initial load of `/`, 4 reloads, direct navigation to `/progress` and `/workouts`, cross-origin hop and back | **failed first**: initial `/` had no COOP/COEP and was not isolated. Cause: Expo CLI serves `/` from its manifest middleware ahead of Metro, so `enhanceMiddleware` never ran for it; deep URLs were fine. The Orca "alternating reloads" were the same bug (reloading `/` vs `/sign-in`). Fixed in `98f9596`; rerun: isolated with both headers on every load in Chrome, 5/5 reloads in Orca |
| Two tabs, same account (same browser profile) | **failed first**: second tab could not open the OPFS database and showed "No connection" with a raw browser error. Now one active tab per account (`8391ef6`): second tab shows "Open in another tab" + Retry; holder reloads keep the lock (3/3); a workout finished in tab 1 synced once (server: 2 events, 200 XP, unchanged after tab 2 took over); an offline routine edit in a closed tab synced from the next tab; sign-out in one tab moved the other to sign-in; signing in again leaves exactly one active tab (a sign-in race that opened the database without the lock was found and fixed in the same commit) |
| Simultaneous edits in two tabs | not possible by design now (the second tab cannot open the database), so no lost writes or duplicate rewards from concurrent writers |
| Coach integration tests with the local env exported | 5/5 pass (scripted model + local Supabase; no Gemini needed). Full coach suite: 51 pass. No external blocker |

## Android build attempt via WSL (2026-11-25/26)

Route: Ubuntu WSL2 (Linux paths, no 260-char limit), user-space toolchain (Node 24.13, Temurin 17, Android
cmdline-tools, NDK 27.1.12297006, CMake 3.22.1, platforms 36/37), fresh clone of `main` at `34ab8bb` on ext4,
`npm ci --ignore-scripts` (dev-only `better-sqlite3` needs `make`, not installed: no sudo), `expo prebuild`,
`./gradlew assembleDebug -PreactNativeArchitectures=x86_64`.

| Attempt | Furthest point | Stopped by |
| --- | --- | --- |
| 1 | `:expo:generateInlineModules` | my malformed `gradle.properties` append (fixed) |
| 2 | `:react-native-screens:buildCMakeDebug` | WSL kernel OOM kill of Gradle JVM (7.8 GB VM cap) |
| 3–4 | configuration / `:react-native-gesture-handler:compileDebugKotlin` | Ubuntu instance torn down (`Wsl/Service/E_UNEXPECTED`); host free RAM 0.7–1.4 GB, commit ~33/36 GB; once by Modern Standby overnight |
| 5 | `:react-native-reanimated` native C++ (22 compiler processes) | OOM kill (2 workers did not bound ninja) |
| 6 | native C++ with `taskset -c 0-2` | `Wsl/Service/E_UNEXPECTED` again (host memory) |

Kotlin/Java compilation of all modules completed (incremental outputs kept in the WSL clone); **no APK was
produced**, so no device check (M0/M1 checklists, Maestro, set-save latency) has been executed.

Needed to finish (user action, pick one):
1. Free host memory: close other heavy apps (VS Code windows, browsers) and stop Docker/Supabase during the build,
   then rerun the same incremental command; or
2. Add `%USERPROFILE%\.wslconfig` with e.g. `[wsl2]` `memory=8GB` `swap=8GB` `processors=4`, run `wsl --shutdown`,
   rerun (global WSL setting; affects Docker Desktop); or
3. Enable Windows long paths (admin: `LongPathsEnabled=1`) and build natively on Windows; or
4. EAS Build (needs an Expo account, O-06).

## Risk closure (2026-11-25)

| Risk | Result | Evidence |
| --- | --- | --- |
| Account switch between the account check and request dispatch | **Race demonstrated and fixed**: A's queued routine was stored with `owner_id = B`. RPCs now send the issuing account's token explicitly after checking user id and token `sub`; a generation counter discards late responses after sign-out/switch (op stays inflight, resent idempotently). | `app/src/services/sync/account-isolation.test.ts` (5, failed before fix), gated `sync.integration.test.ts` (11/11) |
| Concurrent coach limits | No race found: one winner for the last hourly and daily slot, rejected attempts use no budget, 6 concurrent duplicate POSTs make 1 provider call and 1 draft. Tests not mutation-checked against a broken version. | `services/coach-api/tests/test_integration_local.py` (passed 3 consecutive runs; full suite 50) |
| Readiness script branches | Restart-once success, terminal failure after 10 bounded re-probes, no Kong container, non-local URL refusal | `node --test scripts/supabase-ready.test.mjs` (5/5, command stubs) |
| Python dependency advisories | `pip-audit` (isolated scratch venv) on the 56 frozen coach packages: no known vulnerabilities | run 2026-11-25 |
| Invalid image uploads | Local Storage enforces only the declared MIME label and size (HTML labelled `image/png` and a 30000×30000 header-only PNG were accepted). Client now checks real signature, header dimensions ≤ 4096 and byte limits before upload. **Not a trusted boundary**: a modified client can bypass it; server-side inspection would need a new service (not added). | `app/src/services/image-validation.test.ts` |
| Full-history progress work during logging | 20 set saves with logger + hidden Home/Progress: 0 history reads, 0 consistency recomputations (was 22). Ceiling: full-history read (one query per session) still runs on focus and is unbounded in history size. | `app/src/features/progress/screens.test.tsx` |

External-release prerequisites remain open under O-11 (account deletion incl. Storage cleanup, age eligibility,
reporting, final privacy decisions). Recorded proposals in DECISIONS.md are not user acceptance of those risks.

## Review pass (2026-11-25)

Independent review by five parallel reviewers (data/sync, security, coach, screens, performance/docs); fixes
committed with regression tests. Findings and resolutions:

| Severity | Finding | Fix |
| --- | --- | --- |
| High | Sync adapter used whichever session was current: an account switch mid-cycle could push A's ops as B or pull B's data into A's DB (`app/src/services/sync/supabase-rpc.ts`) | adapter bound to one user id; foreign session pauses sync |
| High | Records/XP/"new record" computed from the last 50 sessions only (`features/progress/use-progress-data.ts`) | read full history |
| High | Coach approval compared the client-sent base, so a stale draft could be re-based; edited content not revalidated | base must equal the draft's; content checked against stored draft (D-32) |
| High | Late model result could report a cancelled draft as ready; daily operator cap per process only | `coach_save_draft` pending-only transitions; DB-backed caps (D-33) |
| High (perf) | Hidden Home/Progress recomputed history on every set save; logger rerendered every row each second | focus-gated reads; isolated clock/timer components |
| Medium | History, feed and comments paged by timestamp only (ties skipped) | `(timestamp, id)` keyset cursors + index; API and SQLite tie tests |
| Medium | Profile/settings edits online-only despite PROFILE-02/SETTINGS-01 offline use (D-28) | `account_settings` sync aggregate (D-30) |
| Medium | Startup refresh overwrote pending settings edits | skipped while pending/conflict |
| Medium | Avatars readable across blocks; `has_weekly_goal` leaked other accounts' onboarding state; anon execute on helpers | block-aware avatar policy, caller-only helper, grant cleanup |
| Medium | Coach 90 s budget did not cover DB calls; Gemini errors unmapped; stuck `pending` polled forever | one deadline; error mapping tested through the real adapter; bounded polling with re-ask |
| Medium | "Delete both" deleted the workout when post deletion failed; missing confirmations; photo failure spinner | fixed with RNTL tests |
| Medium | Feed like/comment counts ran per-row RLS | definer count helper |
| Low | Post-reset 502 (Kong stale upstream IPs); back-to-back suites hit local sign-in limit | `scripts/supabase-ready.sh`; local limit 300 (D-34) |
| Low (open, not user-accepted) | Direct `coach_save_draft` by a user (D-32 proposal); private post counts on profile cards; files left on account deletion | recorded under O-11 as external-release prerequisites; recording is not user acceptance |

Dependency audit: `npm audit` reports 20 (prod tree) / 26 (full) moderate advisories, all in build/test tooling
(minimatch via `@expo/fingerprint`, jest/glob, esbuild via drizzle-kit), not app runtime; suggested fixes are
breaking downgrades and were not applied. `pip-audit` unavailable, so no Python advisory scan was run.

Final verification after the review (fresh `supabase db reset --local`, then `scripts/supabase-ready.sh`):

| Check | Result |
| --- | --- |
| `npm run typecheck`, `npm run lint` (app) | pass, 0 problems |
| `npm test` (app) | 21 suites / 140 tests pass; integration suite skipped by design |
| `npm run test:integration` (app, local stack) | 10 / 10 pass |
| `supabase db lint --local --level warning` | no schema errors |
| `supabase test db` | 13 files / 248 assertions pass |
| `node --test supabase/tests/api/*.test.mjs` | 21 / 21 pass (run twice, back to back with the other suites) |
| coach `pytest` (local env exported) | 47 pass |
| Mermaid diagrams | structural check only (no browser renderer available) |
| Not run | native builds, `expo export`, `expo-doctor`, Maestro, live Gemini, device performance |

Known limits after review: two workouts or posts can still race only at the database level for direct writes
(app uses RPCs); a tiny window exists between the session check and a request inside supabase-js; hourly coach cap
verified sequentially, not under real concurrency; the floating resume bar position over native tabs needs a device.

## Execution DAG (2026-11-25, M2–M7 session)

Contracts are frozen in [CONTRACTS.md](../architecture/CONTRACTS.md). Tasks run in parallel as soon as prerequisites are done;
a task counts as integrated only against its real dependency. One owner per path; the lead owns
`app/package.json`, lockfile, `app/app.json`, `app/src/domain/*`, root navigation and consolidated docs.

```mermaid
flowchart TD
  T0["T0 contracts + batched deps (lead)"] --> T1["T1 catalog import + local schema/repositories/outbox (data)"]
  T0 --> T2["T2 server training schema + sync RPCs + rewards (backend)"]
  T0 --> T5["T5 coach service (coach)"]
  T0 --> T6["T6 social schema/RPCs/storage (backend, after T2)"]
  T1 --> T3["T3 workout/catalog/logger screens (workouts UI)"]
  T1 --> T4["T4 client sync worker + status/conflicts (data)"]
  T2 --> T4
  T1 --> T7["T7 progress calculations (progress)"]
  T2 --> T8["T8 reward summary client + pet (progress)"]
  T7 --> T9["T9 Home/Progress/achievements/body weight (progress)"]
  T8 --> T9
  T3 --> T10["T10 coach app + approval (coach)"]
  T4 --> T10
  T5 --> T10
  T3 --> T11["T11 publication + community UI (community)"]
  T4 --> T11
  T6 --> T11
  T3 & T4 & T9 & T10 & T11 --> T12["T12 integration, M1 leftovers (avatar, sign-out warning), docs, final checks (lead)"]
```

| Task | Milestone | Requirements | Owner paths |
| --- | --- | --- | --- |
| T1 | M2 | CAT-01/02, PLAN-01, SESSION-01..04, NFR-02/03 | `app/src/db/**`, `app/scripts/**`, `app/assets/catalog/**` |
| T2, T6 | M3, M4, M6 | SYNC-01, GAME-01, SOCIAL-01..05, NFR-04 | `supabase/**` |
| T3 | M2 | CAT-01/02, PLAN-01, SESSION-01..04 | `app/src/features/{catalog,workouts}/**`, their routes |
| T4 | M3 | SYNC-01, AUTH-02, NFR-08/09 | `app/src/services/sync/**`, `app/src/features/sync/**` |
| T5, T10 | M5 | COACH-01/02, PROFILE-01, NFR-05/10 | `services/coach-api/**`, `app/src/features/coach/**` |
| T7–T9 | M4 | PROGRESS-01, GAME-01/02, NFR-11 | `app/src/features/{progress,gamification}/**`, `app/src/components/characters/**` |
| T11 | M6 | SOCIAL-01..05 | `app/src/features/community/**` |
| T12 | M1, M7 | AUTH/PROFILE leftovers, NFR-06/08/09 | lead |

## M0 — Toolchain and native compatibility spike

**Requirements:** NFR-07, NFR-12. **Depends on:** nothing.

Work:
- (Done by hand, D-12; the `reset-project` script no longer exists.) Run `npm run reset-project` in `app/` (moves starter to `app/example/`, which is gitignored), or delete
  starter screens deliberately; keep `src/app/` thin.
- Fix the 3 current `npx tsc --noEmit` errors; configure ESLint (`npm run lint`) and jest-expo + RNTL with
  one real test; add `typecheck`/`test` npm scripts and record them in [CONTRIBUTING.md](../../CONTRIBUTING.md#commands-verified-against-this-repository-on-2026-11-25).
- Set app name/scheme/bundle IDs (blocked on **O-05**).
- `npx expo install expo-sqlite expo-dev-client`, Rive + Nitro, and confirm Reanimated/worklets already present.
- Central tab shell (Home, Workouts, Coach, Community, Progress) with placeholder screens.
- Spike screen: write a row to SQLite, force-close, reopen, read it; play a sample Rive file with a static
  fallback; run a Reanimated keyframe respecting reduced motion; open a deep link via the scheme.

Likely files: `app/package.json`, `app/app.json`, `app/eas.json` (if EAS chosen), `app/src/app/_layout.tsx`,
`app/src/app/(tabs)/*`, `app/src/components/app-tabs.tsx`, `app/src/navigation/tabs.ts`, `app/jest.config.js`.

Acceptance: typecheck, lint, and tests pass; Android and iOS development builds run the spike; `npx expo-doctor`
clean or findings documented.
Blockers: **O-04** Rive compatibility, **O-05** identifiers, **O-06** iOS build path.

### M0 status (2026-11-25)

**Done (code):** starter demo removed (D-12); central tab shell `app/src/navigation/tabs.ts` + thin routes in
`app/src/app/(tabs)/`; dev-only route `app/src/app/dev/verify.tsx` →
`app/src/features/dev-verification/` (SQLite probe, Rive sample with static fallback, Reanimated keyframe with
`ReduceMotion.System`, deep-link param); provisional identifiers `com.rubenyh.aigym` / scheme `aigym` (O-05);
Rive sample `app/assets/rive/rating.riv` with [attribution](../../app/assets/rive/ATTRIBUTION.md); ESLint, jest-expo.

Installed native packages: `expo-sqlite ~58.0.18`, `expo-dev-client ~58.0.21`, `@rive-app/react-native 0.5.18`,
`react-native-nitro-modules 0.36.5` (D-11); Reanimated 4.7.1 / worklets 0.13.0 and Expo Router were already present.

| Check | Command (from `app/`) | Result |
| --- | --- | --- |
| Typecheck | `npm run typecheck` | pass |
| Lint | `npm run lint` | pass, 0 problems |
| Unit tests | `npm test` | pass, 2 suites / 11 tests (tab config ↔ route files; Rive fallback; SQLite count read-back; deep-link param) |
| Dependency health | `npx expo-doctor` | 20/20 checks passed |
| Android JS bundle | `npx expo export --platform android --output-dir <tmp>` | pass; Hermes bundle built, `rating.riv` included as asset |
| Android native build | `npm run android` (emulator `Medium_Phone_API_36.1`, JDK 17) | **FAIL — environment blocker O-13** |
| Android device verification | manual steps below | **not performed** (no installed build) |
| iOS build / device | — | **pending O-06** (config prepared, not verified) |

Unit tests mock the Rive runtime and SQLite; they do not prove native behavior.

**Android build failure (O-13).** Prebuild succeeds; Gradle fails in native CMake/ninja steps with
`ninja: error: mkdir(CMakeFiles/reanimated.dir/C_/repos/clases/heterogenas/ai-gym-app/app/node_modules/react-native-reanimated/Common/cpp/reanimated/CSS/common/filters): No such file or directory`.
Windows `HKLM\SYSTEM\CurrentControlSet\Control\FileSystem\LongPathsEnabled` is `0`, so object paths over 260
characters fail. Attempts: CMake 3.31.6 (ninja 1.12.1) via `cmake.dir` in gitignored `app/android/local.properties`
— same error; `subst` short drive — Gradle resolves back to the long path; temporary worktree at `C:\ag` —
Reanimated compiled but `react-native-gesture-handler` codegen still exceeded 260 characters. Not a package
incompatibility: no package was downgraded or swapped.

Resolution options (user decision): enable Windows long paths (admin, then reboot/new shell) and keep CMake
3.31.6; or build in WSL/Linux; or EAS Build (account, see O-06).

**Reproduce / finish verification after O-13 is resolved:**

```bash
cd app
npm ci
# Windows only: Android SDK CMake 3.31.6 and long paths enabled
#   sdkmanager "cmake;3.31.6"
#   echo cmake.dir=C:/Users/<you>/AppData/Local/Android/Sdk/cmake/3.31.6 >> android/local.properties  (after prebuild)
npm run android                 # prebuild + Gradle build + install com.rubenyh.aigym on emulator/device
npx expo start                  # Metro for the development build
adb shell am start -W -a android.intent.action.VIEW -d "aigym://dev/verify?source=adb" com.rubenyh.aigym
```

Device checklist (record device, OS version, result):
1. Deep link opens **M0 verification** showing `Opened via deep link (source=adb)`.
2. Press **Increment and save** twice; note count; `adb shell am force-stop com.rubenyh.aigym`; reopen via deep link; count unchanged.
3. Rive sample animates; **Force static fallback** shows the static character; screen stays usable.
4. **Replay keyframe** pops the badge; enable Settings → Accessibility → Remove animations, relaunch: badge appears
   without animating, status text says reduced motion on, Rive autoplay off.
5. All five tabs render; Home shows the dev link only in development builds.

M0 exit remains open until steps 1–5 pass on Android. iOS repeats them after O-06.

## M1 — Backend foundation, auth, account-scoped local DB

**Requirements:** AUTH-01, AUTH-02, PROFILE-02, NFR-04, NFR-05, NFR-08, SETTINGS-01 (preferences storage).
**Depends on:** M0.

Work:
- Supabase migrations: `profiles`, `user_settings`, `weekly_goals`, `training_profiles`, `body_weight_entries`
  with RLS; pgTAP tests in `supabase/tests/` for owner-only access across two accounts.
- Supabase client with supported session persistence (secure storage where feasible); email/password, reset,
  verification, Google sign-in with return to the app scheme.
- Per-account SQLite file (D-10), Drizzle schema + migrations run before any query; sign-out warns about
  pending changes.
- Onboarding: handle, display name, units, timezone, weekly goal.

Likely files: `supabase/migrations/*`, `supabase/tests/*`, `supabase/config.toml` (redirect URLs, Google),
`app/src/services/supabase/*`, `app/src/db/{schema,migrations,client}.ts`, `app/src/features/auth/*`,
`app/src/features/onboarding/*`.

Acceptance: `supabase test db` proves account B cannot read A's private rows; sign-in → onboarding → Home;
offline relaunch of a signed-in user reaches local data without a login loop; switching accounts shows no
previous-account data.
Blockers: **O-05**, **O-07** Google credentials (email/password not blocked).

### M1 status (2026-11-25)

**Implemented**
- Server: migration `supabase/migrations/20261125120000_m1_identity_settings.sql` — `profiles`, `user_settings`,
  `weekly_goals`, `training_profiles`, `body_weight_entries`, private `avatars` bucket; constraints, index, explicit
  grants (none for `anon`), RLS on every table, frozen weekly-goal history, timezone change from next week, atomic
  `complete_onboarding` and `schedule_weekly_goal` RPCs. Documented in [DATA-DICTIONARY.md](../database/DATA-DICTIONARY.md)
  and [DB-DIAGRAM.md](../database/DB-DIAGRAM.md).
- `supabase/config.toml`: `site_url = "aigym://"`, redirect allowlist `aigym://**`, email confirmations on, Google
  provider block present but disabled (env references, O-07).
- App: Supabase client (`app/src/services/supabase/`) with PKCE and chunked `expo-secure-store` session storage;
  generated DB types; per-account SQLite file with Drizzle schema/migrations (`app/src/db/`); account provider and
  route guards (signed-out → auth, no profile → onboarding, otherwise tabs; cached account opens offline);
  sign-in, sign-up with email confirmation, password reset, `auth/callback` return route, Google OAuth action;
  onboarding; Profile & settings (display name, visibility, units, timezone, weekly goal from next week, sign-out).

**Checks run**

| Check | Command | Result |
| --- | --- | --- |
| Migration from scratch | `supabase db reset --local` (repo root) | pass |
| Schema lint | `supabase db lint --local --level warning` | no errors |
| Database permission tests | `supabase test db` | pass, 6 files / 60 assertions (two accounts, anon, frozen goals, RPC atomicity, storage folders) |
| API isolation (PostgREST, RPC, Storage) | `set -a; eval "$(supabase status -o env)"; set +a; node --test supabase/tests/api/*.test.mjs` | pass, 6 tests |
| Auth redirect allowlist | ad-hoc sign-up/reset against local stack, links read from Mailpit | `aigym://auth/callback` and `…?next=reset-password` accepted |
| App typecheck / lint / unit tests | `npm run typecheck`, `npm run lint`, `npm test` (in `app/`) | pass; 6 suites / 32 tests (secure-storage chunking, account-state offline resolution, per-account DB isolation, validation) |

Native config changed (`expo-secure-store` config plugin in `app.json`; new JS deps `@supabase/supabase-js`, `drizzle-orm`, `zod`): the next development build must include them. No native build was run this milestone.

**Not verified (needs a device build, O-13):** screens and route guards on a device, secure-store persistence,
email-link deep links into the app, offline relaunch, account switch on one device. Google sign-in is untestable
until O-07. The device checklist for M1 is added to the M0 checklist run.

**Deferred inside M1 scope (recorded, not dropped)**
- Avatar picking/upload UI: storage and policies exist; picker needs `expo-image-picker` (native dependency) — add
  with the next native build.
- Training-profile form (PROFILE-01): table and RLS exist; form lands with the coach flow (M5), where it is first
  required.
- Settings and profile edits are online-only until the M3 outbox; offline they show the cached values and an error.
- Sign-out pending-changes warning (NFR-08): nothing is pending before the M2 outbox; add the warning with it.

M1 device checklist (with M0 checklist, after O-13): sign up → confirm link opens app → onboarding → Home; force-stop
offline relaunch reaches Home; sign out, sign in as a second account → no first-account data; password reset link
opens New password screen.

## M2 — Catalog and manual training (offline)

**Requirements:** CAT-01, CAT-02, PLAN-01, SESSION-01..04, SETTINGS-01, NFR-01, NFR-02, NFR-03 (migrations).
**Depends on:** M1.

Work:
- Import pinned dataset metadata (IDs as strings, counted/validated); no restricted media (**O-01**).
- Custom exercises (archive, never delete referenced definitions).
- Routine/program CRUD; session snapshots from routines; empty sessions; one active session.
- Logger: set complete/edit/add/remove, notes, previous results, rest timer with persisted deadline.
- Every mutation = SQLite change + outbox row in one transaction (outbox table exists now; sending is M3).
- Canonical units (integer grams), unit conversion at display/input only.

Likely files: `app/src/db/schema/*`, `app/src/db/repositories/*`, `app/src/features/workouts/*`,
`app/src/features/catalog/*`, `app/src/stores/active-workout-ui.ts` (transient only), `app/src/lib/units.ts`,
`scripts/import-exercises.*`.

Acceptance: force-close mid-workout recovers all committed sets; failed transaction leaves neither session
change nor outbox row; editing a routine leaves old sessions unchanged; unit switch changes display only;
migration upgrade fixture test.
Blockers: **O-02** dataset pin.

## M3 — Synchronization engine

**Requirements:** SYNC-01, AUTH-02, NFR-02, NFR-03, NFR-09. **Depends on:** M1, M2.

Work:
- Server: `operation_receipts`, `server_change_log`, revisions/tombstones on training tables; transactional
  RPCs per aggregate validating ownership and base revision; repeated operation ID returns prior result.
- Client: per-account serialized worker; ordered push per aggregate with rebasing of dependent commands;
  ordered paged pull applied with cursor in one transaction; pending local edits never overwritten.
- Conflict records with user recovery; backoff + jitter; auth pause/resume; sync status/retry screen.
- Triggers: foreground, reconnection, manual. No claims about background execution.

Likely files: `supabase/migrations/*sync*`, `supabase/tests/*sync*`, `app/src/services/sync/*`,
`app/src/db/schema/outbox.ts`, `app/src/features/settings/sync-status.tsx`.

Acceptance (see skill `verify-sync-rewards`): duplicate push and lost acknowledgement yield one session;
deletion propagates as tombstone; restart mid-sync resumes; conflict preserves both versions; expired
token pauses instead of spinning.

## M4 — Progress and gamification

**Requirements:** PROGRESS-01, GAME-01, GAME-02, NFR-11, NFR-06 (fallbacks). **Depends on:** M3.

Work:
- Central versioned rules config (XP, level curve, badge and pet thresholds) — D-03.
- Server-authoritative `reward_events` (unique source/reason/rule-version key), achievement/pet unlocks,
  derived in the session-sync transaction or an idempotent follow-up; local provisional values marked pending.
- PRs, volume, consistency with frozen weekly goals/timezones; body-weight history.
- Pet (Rive, placeholder asset) + coach character components with static fallback and reduced motion.

Likely files: `app/src/features/gamification/rules.ts`, `app/src/features/progress/*`,
`app/src/components/characters/*`, `supabase/migrations/*rewards*`, `supabase/tests/*rewards*`.

Acceptance: save/edit/delete/restore of a session never multiplies XP; missing weeks never subtract;
unit switch creates no PR; timezone/goal change keeps historical weeks; fixture tests for week boundaries.
Blockers: **O-03** final assets (placeholder allowed).

## M5 — AI coach

**Requirements:** COACH-01, COACH-02, PROFILE-01, NFR-05, NFR-10. **Depends on:** M1, M2 (catalog);
approval application needs M3.

Work:
- `services/coach-api/`: FastAPI, Supabase token verification, LangGraph nodes per [AI_COACH.md](../architecture/AI_COACH.md),
  Pydantic contracts, deterministic validation, one repair, request-ID idempotency, rate limit.
- Provider adapter with mocked responses first; Gemini integration after **O-08**.
- `coach_requests`/`coach_drafts` tables with RLS; approval RPC with approval receipt + base-revision check.
- App: profile completeness, request form, status, draft editor, change summary, approve/cancel.

Likely files: `services/coach-api/**`, `supabase/migrations/*coach*`, `app/src/features/coach/*`,
`app/src/services/coach-client.ts`.

Acceptance: pytest evaluation cases from AI_COACH.md pass with mocked provider; invalid output/timeout never
modifies the active program; duplicate and stale approvals are rejected.
Blockers: **O-08** model/key (live only), **O-09** hosting/Python version.

## M6 — Social

**Requirements:** SOCIAL-01..05, PROFILE-02, NFR-04. **Depends on:** M3, M4.

Work:
- `follows`, `blocks`, `posts`, `likes`, `comments` with RLS honoring visibility, approved follows, and
  two-way blocks; private Storage bucket with short-lived URLs.
- Publication with stable publication ID, exact-field preview, recoverable photo upload, orphan cleanup.
- Feed, profile, comments, likes (TanStack Query, online-only); copy to independent routine (no XP).
- Permission refresh purges inaccessible cached rows.

Likely files: `supabase/migrations/*social*`, `supabase/tests/*social*`, `app/src/features/social/*`.

Acceptance (see skill `check-supabase-privacy`): two/three-account tests for public/private/follow/
remove/block/public→private; posts contain no private fields; failed upload keeps the session saved;
publish retry creates no duplicate.

## M7 — Polish and release gates

**Requirements:** NFR-01, NFR-06, NFR-09 and all [release gates](DELIVERY_PLAN.md#release-gates-for-the-prototype).
**Depends on:** M4, M5, M6.

Work: accessibility pass, reduced-motion and static-fallback audit, Lottie only where useful, Maestro smoke
suite (sign-in, offline workout recovery, publication), profiling on reference devices.
Blockers: **O-10** reference devices; **O-11** only if external release is planned.

---

## UI identity slice (2026-11-29)

Branch `ui/identity-slice`; spec [2026-11-29-ui-identity-design.md](../design/2026-11-29-ui-identity-design.md), decision D-36, character contract [CHARACTERS.md](../architecture/CHARACTERS.md). Milestone: M7 (polish). Code-complete for the Home, train, celebrate path:

| Area | Commits |
| --- | --- |
| Design tokens with WCAG contrast check | `a3cded7` |
| Nunito typography | `590c5a7` |
| es/en translations with device locale | `bc9c339` |
| Motion keyframes and haptics wrapper | `f7a1876` |
| 3D buttons, cards, chips, XP bar, progress ring | `ec08404`, `d3ff70c` |
| Character contract, static art, Rive data binding | `572873a` |
| Provisional Lottie moments | `6571e45`, `8300d70` |
| Confirmed-only celebration queue | `5c488f9` |
| Branded tab shell with desktop side rail | `b344873` |
| Home redesign | `f1fda34` |
| Hevy-dense logger with instant set completion | `7aad704`, `73aab04`, `c2ffea5` |
| Workout summary with confirmed celebrations | `fdd5a77`, `752b2a3` |

Commits after the Task 12 table above (`git log --oneline 752b2a3..HEAD`, extended through `142bc8f`; the docs commits of this round follow):

| Commit | Subject |
| --- | --- |
| `addf0e9` | docs: record UI identity decisions (D-36) |
| `02dfa53` | docs: split D-36 status into confirmed (C-11) and builder defaults |
| `ab62ee6` | fix(ui): use dotlottie-react's exported setWasmUrl on web |
| `4b1a4b9` | fix(ui): flat styles for web tab Slot children; svg translate on web |
| `d5fc697` | fix(ui): web rail stacks tabs in a column; bottom bar wraps at 200 % zoom |
| `720e701` | fix(ui): web entering animations use Reanimated presets, not Keyframes |
| `9d44441` | fix(ui): set row wraps below 380 px so 200 % zoom clips nothing |
| `2d0a593` | fix(ui): progress ring rotates with an SVG transform string |
| `5632616` | fix(ui): summary volume tile shows the unit as its own line |
| `2d1be8e` | fix(ui): unique clipPath id per CoachArt instance |
| `15e5da9` | fix(i18n): cache one translator per locale, lazy PluralRules with fallback |
| `7d4586b` | fix(ui): borderStrong token gives logger controls 3:1 contrast |
| `cbabd09` | chore: ignore local .superpowers/ agent workspace |
| `ef24bdf` | docs: drop link to the local-only slice plan |
| `3c60bfd` | fix(ui): keep one celebration Modal open across the queue |
| `72426f9` | docs(decisions): note celebration Modal sequencing is unverified on iOS |
| `c8821a4` | fix(ui): ignore celebration input for motion.slow after each new item |
| `cf51ba5` | docs(decisions): record the 400 ms celebration input lockout |
| `ddf45c2` | fix(ui): translate slice copy and headers, wrap active session bar, Done goes Home |
| `50c50c1` | feat(workouts): fire a success haptic after finishing a workout |
| `f6175b1` | feat(characters): fire summary pet celebrate, size Home coach 64, align CHARACTERS.md with wiring |
| `7d9ec3e` | chore(app): remove unused Meter and logger i18n keys |
| `c8a028a` | fix(progress): silence set-state-in-effect lint for the summary celebrate signal |
| `eab45da` | docs(agents): list src/design and src/i18n, sync e2e is 11 tests |
| `a6435d9` | docs(decisions): D-36 web animation presets, compact set row, content width cap |
| `921139a` | docs(plan): UI identity slice results, commits and test counts |
| `b156b7c` | docs(plan): point the Task 1-12 commit table at the rewritten history |
| `0ec4088` | fix(characters): fire a celebrate raised while the native .riv is still loading |
| `372fe44` | docs(characters): coach celebrating mood is used by the celebration overlay |
| `9126ec3` | fix(workouts): keep the set table Previous header whole at 380-390 px |
| `142bc8f` | fix(workouts): drop Resume under the session bar label when the row is too narrow |

Frontend checks at `142bc8f`, via `npx jest --runTestsByPath <all test files>`: 38 suites passed, 1 skipped; 330 tests passed, 11 skipped. Typecheck 0 errors after regenerating typed routes first; lint exit 0. Plain `npm test` on this machine currently discovers only 5 suites / 80 tests, and plain `npm run typecheck` reports 49 typed-route errors (TS2322/TS2345). Both come from the same Node 24.19 + OneDrive issue: Node reports OneDrive cloud files as symlinks, so jest pattern discovery misses tests and expo typed-route generation emits no routes. They are local environment quirks, not repo defects; the CONTRIBUTING.md command statuses are unchanged.

Backend suites at `02dfa53` (backend untouched since), run by the controller: `bash scripts/supabase-ready.sh` ok; `supabase test db` Files=13 Tests=248 PASS; `npm run test:integration` 11/11; coach `pytest` 51 passed (local env); `node --test supabase/tests/api/*.test.mjs` 21/21 twice (one run right after `db reset` was 15/21 on duplicate handles, so it is flaky right after a reset); `supabase db lint --local --level warning` no errors.

Task 14 results (Playwright MCP on `npx expo start --web --port 8081` plus the local stack):

- Run 3 (`4b1a4b9`): full flow sign-up, onboarding, Home, 2 sets (Enter completes), finish, summary, 4 confirmed overlays, Continue, no replay on reload; light, dark, es-MX and reduced motion. Six bugs found (rail laid out as a row; web entering left `position: absolute`; 200 % zoom overflow of the tab bar and set row; progress-ring transform-origin DOM warning; volume unit wrap; coach stripe clip id collision), fixed in `d5fc697..2d1be8e`.
- Run 4 (`2d1be8e`): 8/8 re-checks pass; regression sweep light and es-MX pass; no console errors.
- Viewports 390x844, 820x1180, 1440x900. Earlier blockers were fixed in `ab62ee6` and `4b1a4b9`.
- Closing-round browser pass (`142bc8f`):
  - Setup: Playwright MCP against `npx expo start --web --port 8081` and the local stack, locale es-MX, a fresh account per config. Under Node 24.19 with the repo in OneDrive, Metro's file crawler also sees no files (web bundle 404 "Unable to resolve ./node_modules/expo-router/entry"), so the pass used a local, uncommitted preload that re-types readdir Dirents via stat (`NODE_OPTIONS=--require ...`).
  - Configs: 390x844 light, 390x844 dark, 1440x900 light, 1440x900 dark.
  - Flow, every config: sign-up, onboarding (weekly goal 1), Home, free workout, Barbell Bench Press, 2 sets of 102.5 kg x 8 (Enter completes), finish, summary.
  - Celebration: four overlays appeared chained in order in one Modal: level 2, badge "First weekly goal", badge "First workout", weekly goal met. A double tap (about 120 ms apart) on the first overlay dismissed only that one. "Done" (Listo) navigated to Home ("/"). No overlay replayed after Done or after a reload.
  - Console: no errors in 3 of the 4 runs. The 390 light run logged two "401 Unauthorized" resource loads, not reproduced in the other runs.
  - Layout: the logger "Anterior" header renders on one line at 390 px; at 380 px nothing overflows; "102.5" fits the weight input; at 195x422 (200 % zoom of 390) the Home active-session bar label takes 2 lines with "Reanudar" below it.
  - Earlier pass, same session, at `921139a`: found the "Anterior" mid-word break and the session-bar mid-word break, fixed in `9126ec3` and `142bc8f`.

Not run or not verifiable: native builds (O-13 Windows path length; O-06 iOS needs macOS or EAS), devices, VoiceOver/TalkBack, final Rive `.riv` files (not authored), live Gemini.

---

## Cream and sage redesign (2026-12-07)

Branch `feat/redesign-cream-sage` (based on `ui/identity-slice`); decision D-37. Milestone: M7 (polish). The design handoff lives outside the repository and is not committed. Phone screens first, then the desktop layouts (`useIsDesktop`, width >= `layout.railBreakpoint`). Not pushed, no PR.

| Commit | Subject |
| --- | --- |
| `ab05a61` | feat(theme): apply cream and sage tokens |
| `21995f6` | feat(ui): restyle base components with cream and sage tokens |
| `ecd7e5b` | feat(account): store the chosen coach and pet in account settings |
| `f539e14` | feat(characters): three coaches and three pets with static SVG art |
| `baf4ef6` | feat(team): choose the coach and the pet |
| `f988e45` | feat(nav): tab bar with icon pills and desktop rail with team card |
| `8c0a7a4` | feat(home): cream and sage home with pet card, streak and today card |
| `5fb077f` | feat(workouts): extend a running rest timer by 15 seconds |
| `d2e0df5` | feat(ui): overflow menu, caption text and lighter secondary button label |
| `a8bc6f5` | feat(workouts): cream and sage logger with rest banner and collapsed exercises |
| `08e3be1` | feat(summary): cream and sage summary with month calendar, reward rows and overflow menu |
| `8dac1d7` | feat(celebration): sage full-screen celebration with kicker, halo, progress dots and warm continue |
| `119b9db` | feat(workouts): cream and sage train tab with week strip, routine cards and coach offer |
| `091997d` | feat(workouts): cream and sage routine editor with set steppers, expandable targets and saved toast |
| `f0e263b` | refactor(ui): shared toast with the celebrating pet |
| `8ecbe92` | feat(community): history tab with my private sessions and following feed as session post cards |
| `5ec4269` | feat(coach): chat interface with example replies that routes program requests to drafts |
| `30e3aa4` | feat(coach): cream and sage coach chat and draft review with week, changes and approve and activate |
| `bf76487` | feat(progress): cream and sage progress with pet stage, weekly consistency chart, best set trend and records |
| `dc813fe` | feat(progress): desktop grid with 12 weeks of consistency and inline exercise chips |
| `0b0de49` | feat(home): desktop layout with header action, this week card and recent activity |
| `e96343f` | test(progress): desktop layouts for home and progress |
| `cbd4549` | feat(workouts): desktop training tab with wide week strip and routine grid |
| `fced964` | feat(community): desktop history with a privacy and find people aside |
| `176498e` | feat(coach): desktop chat with the proposal reviewed and approved in a side panel |
| `d362929` | feat(workouts): desktop logger with time, progress and rest in a side panel; themed stack headers |
| `04c6321` | feat(workouts): desktop summary in two columns; celebration confetti centered on wide screens |
| `1f11e92` | fix(home): streak tile keeps the unit word whole on a 390 pt phone |
| `cea63a4` | chore(i18n): drop messages no screen uses anymore |
| `539d565` | feat(i18n): localized stack titles and workout history list |
| `d09fe09` | docs(plan): cream and sage redesign status, commits and checks; D-37 redesign defaults |
| `8676e63` | fix(account): keep the chosen coach and pet private in user_settings |
| `a9a0223` | docs(database): coach and pet choice lives in owner-only user_settings |
| `69173ad` | fix(a11y): keep Home, summary, calendar and celebration readable at 200 % text |
| `836ff81` | docs(coach): record the confirmed open coach chat and the pending chat endpoint |

Checks at `539d565`, run in `app/` (repo at `C:/dev/gym`, outside OneDrive): `npm run typecheck` exit 0; `npm run lint` exit 0; `npx jest --forceExit` 40 suites passed, 1 skipped; 372 tests passed, 11 skipped.

**Correction (closing round, 2026-12-07).** The first status of this section said the backend was untouched. That was wrong: `ecd7e5b` added the Supabase migration `20261206120000_profile_team_choice.sql`, edited pgTAP `11_account_settings_sync` and added `14_profile_team_choice`, added SQLite migration `0004_team_choice` (with its snapshot, journal and `migrations.js`), and changed the account and sync tests; none of the backend suites were run at that point. That first version also stored `coach_who`/`pet_who` in `public.profiles`, which any signed-in, non-blocked account can read (`profiles_select_unblocked`), even for private profiles. The branch was never pushed and the migration was never applied to a remote project, so `8676e63` rewrote the same migration file: the two columns live in owner-only `public.user_settings` (checks 0–2, no direct insert or update, still carried by the `account_settings` aggregate, keys optional for operations queued by older app versions), and SQLite 0004 adds them to `user_settings` instead of `account_profile`. pgTAP 14 now proves that account B cannot read A's choice with an approved follow of A's public profile, and neither can a pending requester or a blocked account; `migrations.test.ts` upgrades a 0003-era database with an inflight `account_settings` operation.

Backend and sync checks after `8676e63` (local stack only; `supabase db reset --local`, then `bash scripts/supabase-ready.sh` ok):

| Command | Result |
| --- | --- |
| `supabase test db` | Files=14, Tests=265, PASS |
| `node --test supabase/tests/api/*.test.mjs` (local env exported) | 21 passed, 0 failed |
| `supabase db lint --local --level warning` | No schema errors found |
| `npm run test:integration` (in `app/`, local env exported) | 11 passed |
| `supabase gen types typescript --local --schema public` | `database.types.ts` regenerated |
| check-supabase-privacy (skill) | `user_settings` RLS is owner-only; only owner-scoped `aggregate_doc`/`apply_account_settings` read the team columns; no secrets or unlisted `EXPO_PUBLIC_*` in `app/` |
| verify-sync-rewards (skill) | every checklist scenario maps to an existing test, except an explicit test that missing weeks never subtract XP and the total never drops below zero (true by construction: only positive reward events exist) |

The API test "B sees A public identity but no private fields" asserts the exact `profiles` keys, so it would have failed on `ecd7e5b`.

Final checks at `836ff81`, run in `app/`: `npm run typecheck` exit 0; `npm run lint` exit 0; `npm test -- --forceExit` 40 suites passed, 1 skipped; 377 tests passed, 11 skipped. The coach service tests (`pytest`) were not re-run: `services/coach-api` was not changed.

Browser pass (Playwright MCP on `npx expo start --web --port 8081` with the local stack):

- 390 px: each phone screen was checked in the browser as it was built; Progress in light and dark.
- 1440 px: Home (light and dark), Train, History (light and dark), Coach with the draft in the side panel, logger (Enter completes a set, rest timer in the side panel, dark), summary in two columns, Progress grid.
- Phone regression check of Home, Train and History after the desktop work.
- The coach service was not running: draft review and approval were checked with mocked `**/v1/coach/drafts**` routes, including the stale-draft error.

Closing-round browser pass (Playwright on `npx expo start --web --port 8082 --clear` with the local stack; screenshots kept locally in `.playwright-mcp/redesign/` with the `r2-` prefix, not committed):

- 390 px dark: Home, team picker, Train, routine editor, catalog picker, start from routine, logger (with the rest banner), celebration (four steps), summary, Home after the workout, History and session detail, Progress, Coach, coach proposal, draft review.
- English (`en-US`): Home → logger → celebration → summary.
- 200 % text, simulated with a 195 × 422 window at device scale 4 (the layout width a 390 px phone has at 200 % text): Home, logger, summary, celebration. Home (pet chip, start button, coach tip), summary (greeting, tiles, calendar) and celebration (title and body under Continue) broke HANDOFF §7 and were fixed in `69173ad`, with regression tests; the logger was already fine. A 390 px dark pass after the fixes showed no layout change.
- After `npm run db:generate`, a Metro server that was already running kept serving the old inlined SQL from `migrations.js` (sign-in failed with "no such column coach_who"); restarting with `npx expo start --clear` fixed it.

Noted, not fixed (no §7 rule broken):

- On a cold first load, the first sign-in once showed "Server unreachable"; Retry worked.
- In dark mode the browser scrollbar stays light, and the celebration's scrollbar is white.
- The tab is labelled "Comunidad" while its screen title is "Historial".
- History shows "0 min" for a session the summary shows as "1 min".
- The summary lists the session's +100 XP but not the weekly bonus earned in the same workout.
- The routine editor shows "~1 min" for a routine with no exercises.
- At 200 % text: the stack header title ends with an ellipsis, long words break mid-word, the month calendar scrolls sideways, and a confetti piece can overlap the kicker.
- The dev-only "Abrir verificación nativa" link is visible on the web build.

Pending:

- Screens still in English: auth (sign in, sign up), catalog and exercise picker, achievements body, body weight, exercise detail, session detail, program editor; a free workout is named "Workout" in the Spanish UI.
- Coach chat endpoint `POST /v1/coach/chat` (C-04 updated 2026-12-07; not built in this round). What connecting Gemini needs is listed in [AI_COACH.md](../architecture/AI_COACH.md#open-chat-pending-endpoint); until then the app shows labelled example replies.

Not run or not verifiable: native Android/iOS builds (O-13, O-06), devices, VoiceOver/TalkBack, 200 % text on screens other than Home, logger, summary and celebration, the real coach service and Gemini.

## Delivery 2026-12-08

Course delivery (D-38, runbook [RELEASE.md](../guides/RELEASE.md)), branch `release/v1.0.0`. Feature freeze: only
changes needed to publish. The redesign, the Netlify/Electron build files and the delivery README reached `main`
through PRs #1–#4.

| Commit | Subject |
| --- | --- |
| `d034c77` | build(android): link the EAS project and drop the empty coach URL from the APK profile |
| `a0f44b1` | fix(i18n): format past days without Intl.RelativeTimeFormat on Hermes |

Results (all against the hosted Supabase project `tueznndzxhloxncwnclz`, O-14 closed):

| Build | Where | Result |
| --- | --- | --- |
| Web | https://ai-gym-app-curso.pages.dev (Cloudflare Pages) | COOP/COEP on `/` and deep routes, `crossOriginIsolated`, sign-in, free workout finished at 390 px, no third-party scripts, no console errors |
| Web (first host, not delivered) | https://ai-gym-app-curso.netlify.app | worked at 1280 px, but the free-plan badge covers "Terminar entrenamiento" at 390 px; switched to Pages by user decision (D-38 update) |
| Android APK | EAS build `a10e249e`, Galaxy A25 | sign-up, onboarding, workout from a routine with rest timer, celebrations, summary with +100 XP confirmed; no `adb reverse` |
| Windows installer | `AI-Gym-App-Setup-1.0.0-x64.exe` | installed per user, cross-origin isolated, sign-in, routine created |

Cross-platform check with one account: the routine created in the Windows app appeared on the phone; the workout
finished on the phone from that routine appeared with its XP (level 2, 100 / 250 XP) on the web and in the Windows
app, which also showed the level-up celebration once. Screenshots: `docs/images/android-resumen.png`,
`docs/images/web-inicio.png`, `docs/images/windows-inicio.png`.

Production fix: the first APK (build `db1a0af9`) crashed after sign-in as soon as the account had a workout from
today or yesterday (`Intl.RelativeTimeFormat` does not exist on Hermes for Android; History feed and Train tab).
`a0f44b1` adds a fallback with tests that fail without it. The web and Windows builds were exported from `d034c77`,
before that fix; browsers have `Intl.RelativeTimeFormat`, so their behavior is the same.

Checks run in `app/` at `a0f44b1`: `npm run typecheck` exit 0; `npm run lint` exit 0; `npm test -- --forceExit`
41 suites passed, 1 skipped; 379 tests passed, 11 skipped. Backend suites were not re-run (no backend change).

Not run or not verified: iOS (O-06); a downloaded copy of the installer through SmartScreen (the local file was
installed with `/S`); the coach service and
Gemini (not deployed; hidden since the rebuild, D-39); Google sign-in (not configured).

### Delivery rebuild 2026-12-08

Two changes, then one rebuild of each platform from the new `main` ([RELEASE.md §8](../guides/RELEASE.md)):

- `fix(workouts)`: editing a finished session copies it with a JSON round trip instead of `structuredClone`.
  Tested first on the v1.0.0 APK (Galaxy A25, `adb logcat`): no crash, the edit saved, so this Hermes build has
  the global; the fix removes the dependency. A test deletes `structuredClone` and fails without the fix.
- `feat(nav)`: D-39, the coach is hidden when its service is not configured: four tabs on the phone, the web bar
  and the desktop rail, no "ask the coach" suggestion on Train, no training-profile link in settings. Tests cover
  both cases (no URL: four tabs and no entries; URL set: five tabs).

Rebuilt from `ca10b98` (merge of PR #6) and published in the same v1.0.0 release (assets replaced with
`--clobber`): APK EAS build `5ff34858`, Cloudflare Pages deployment `a181b27c`, Windows installer from the same
export. All three show four tabs; on the APK a finished workout was edited without a crash, a quick workout
finished with +100 XP confirmed, and sign-out/sign-in worked. Results table: [RELEASE.md §8](../guides/RELEASE.md).
Checks at `12c4594`: typecheck exit 0, lint exit 0, `npm test` 43 suites passed (1 skipped), 391 tests passed
(11 skipped).

---

## First concrete step

All milestones are code-complete. The next step is the device checkpoint above (needs O-13 or an EAS/Linux build),
then O-08 (Gemini model/key) for live coach evaluation.
