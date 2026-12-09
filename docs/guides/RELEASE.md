# Release runbook: hosted backend, web, Android APK, Windows installer

Course delivery (due 2026-12-08). Steps in order. **Verified** marks commands run on this repo (2026-12-07 with placeholder values, 2026-12-08 with the
hosted values for the delivery). Work in `C:\dev\gym` (outside OneDrive, see
[SETUP.md](SETUP.md)) on an up-to-date `main`.

Account steps (Supabase, Expo, Cloudflare sign-ups and logins, the database password) are done by the user in the
terminal or the dashboard. Never paste a password or a secret key into a chat, a file or the repo. The project URL
and the anon/publishable key are public by design and are the only values the builds need.

## 1. Hosted Supabase (closes O-14) — done 2026-12-08

Project `ai-gym-app`, ref `tueznndzxhloxncwnclz`, region `us-west-1`. API URL `https://tueznndzxhloxncwnclz.supabase.co`;
the public anon key is in `app/eas.json`. The 11 migrations were applied with `npx supabase@2.75.0 db push`, and
`migration list` shows local and remote equal. With the anon key, `profiles` is denied, as expected, and the Auth
settings answer. **Use CLI 2.75.0 for remote commands:** CLI 3.x rejects `supabase/config.toml` ("inbucket ... is no
longer supported"). Dashboard Auth settings done by the user on 2026-12-08: Confirm email off (`/auth/v1/settings` answers
`mailer_autoconfirm: true`), Site URL `https://ai-gym-app-curso.pages.dev`, redirect URLs `aigym://**` and
`https://ai-gym-app-curso.pages.dev/**`.


1. Create a free project at supabase.com and note the project ref.
2. From the repo root:
   ```bash
   supabase login
   supabase link --project-ref <project-ref>   # prompts for the database password
   supabase db push                            # applies every file in supabase/migrations, buckets included
   supabase migration list                     # local and remote columns must match
   ```
3. In the dashboard:
   - **Authentication → Sign In / Providers → Email:** turn **Confirm email** off. The built-in mail service allows only a few emails per hour; this is recorded as a restriction in the README.
   - **Authentication → URL Configuration:** Site URL = the web URL from step 3. Additional redirect URLs: `aigym://**` and `<web-url>/**`.
   - Google sign-in stays unconfigured; the README says so.
4. **Settings → API:** copy the Project URL and the anon (or publishable) key.

## 2. Web export — verified 2026-12-08 with the hosted values

From `app/`, pass the hosted values explicitly. Explicit variables override a local `app/.env`, so a local URL can
never end up in the build:

```bash
rm -rf dist
EXPO_PUBLIC_SUPABASE_URL=https://tueznndzxhloxncwnclz.supabase.co \
EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon key from app/eas.json> \
EXPO_PUBLIC_COACH_API_URL=https://coach-api-cyan.vercel.app \
npx expo export -p web
```

Output: `app/dist` (about 15 MB, 141 files). It includes `_headers` (COOP `same-origin`, COEP `credentialless`) and
`_redirects` (SPA fallback) from `app/public/`. Check before deploying: the bundle contains
`tueznndzxhloxncwnclz.supabase.co` and no `127.0.0.1:54321` (supabase-js keeps a plain `127.0.0.1` in an internal
host list; that one is expected).

## 3. Web hosting: Cloudflare Pages — verified 2026-12-08

Official URL: **https://ai-gym-app-curso.pages.dev** (project `ai-gym-app-curso`, production branch `main`).

**Why not Netlify:** the site was first deployed to Netlify (`https://ai-gym-app-curso.netlify.app`, left in place,
not the official URL). Netlify's free plan injects a "Powered by Netlify" badge (a fixed iframe plus a
`/.netlify/scripts/hud` script) that covers "Terminar entrenamiento" on a 390 px phone screen; the API refuses to
turn it off (`built_with_badge_enabled`, HTTP 422), and new sites also start behind Netlify login protection
(`sso_login`), which had to be switched off. Cloudflare Pages adds neither.

`wrangler pages deploy` **skips every file inside a folder named `node_modules`**, and Expo puts the wasm files
(wa-sqlite, Rive, Lottie), fonts and some images under `dist/assets/node_modules/` (38 of 141 files). Without them the
app cannot open its database (`expected magic word 00 61 73 6d`, the wasm URL answers with `index.html`). So deploy a
copy of `dist` with that folder renamed, outside the repo. The app code is unchanged:

```bash
rm -rf ../../pages-dist && cp -r dist ../../pages-dist      # from app/; any folder outside the repo
cd ../../pages-dist
mv assets/node_modules assets/vendor
grep -rl "/assets/node_modules/" _expo index.html | xargs sed -i 's#/assets/node_modules/#/assets/vendor/#g'
find . -path "*node_modules*" | wc -l                        # must print 0
cd - && npx wrangler pages project create ai-gym-app-curso --production-branch main   # once
npx wrangler pages deploy ../../pages-dist --project-name ai-gym-app-curso --branch main
```

Notes from the first run (wrangler 4.171.1): the first `pages project create` tried to register a `workers.dev`
subdomain called `app`, failed, and on the way ran its own `expo export` with the local `app/.env` values into
`app/dist` and wrote `app/wrangler.jsonc` plus a `wrangler` dev dependency. Those working-tree changes were gone before
the next commit (`git status` clean), `app/node_modules` was reinstalled with `npm ci --ignore-scripts`, and `dist`
was exported again as in step 2; re-running with `--force` (once) created the project directly on Pages. Check
`git status` and the bundle's Supabase URL after any wrangler command that runs inside `app/`. Cloudflare reported
no redirect-loop warning for `_redirects`, so the file is published unchanged.

Checked on the `pages.dev` URL in Chrome (Playwright on the installed Chrome, 390 × 844 and 1280 × 800):
- `/`, `/progress` and `/training/summary/x` answer 200 with COOP `same-origin` and COEP `credentialless`;
  the wasm files answer `application/wasm`;
- `crossOriginIsolated === true`, `SharedArrayBuffer` defined;
- sign-in works; at 390 px a free workout can be started, a set completed, "Terminar entrenamiento" tapped and the
  summary opens;
- requests go only to the site and to `tueznndzxhloxncwnclz.supabase.co`; no iframe or badge; no console errors.

On Netlify (before the switch) sign-up, onboarding, sign-in and finishing a workout at 1280 px also worked, with
the same headers.

## 4. Windows installer — verified 2026-12-08 with the hosted values

From `desktop/`, after step 2 (it copies `app/dist`; the Windows app is not affected by the Pages copy above):

```bash
npm ci
node node_modules/electron/install.js     # downloads the Electron binary if npm skipped it
npm run dist:win                           # copy-web + electron-builder --win nsis --x64
```

Output: `desktop/release/AI-Gym-App-Setup-1.0.0-x64.exe` (126 MB, unsigned). Installed for the current user with
`AI-Gym-App-Setup-1.0.0-x64.exe /S` (no SmartScreen prompt for a locally built file; a downloaded copy shows it,
choose "More info → Run anyway"): `%LOCALAPPDATA%\Programs\AI Gym App`, desktop shortcut. Driven over CDP
(`"AI Gym App.exe" --remote-debugging-port=9333`; Playwright's `_electron.launch` cannot start the packaged app):
`aigym://app/sign-in` loads cross-origin isolated with `SharedArrayBuffer`, sign-in works, no console errors.

## 5. Android APK with EAS Build — verified 2026-12-08

`app/eas.json` profile `preview` carries the hosted URL and anon key. EAS rejects an empty env value, so
`EXPO_PUBLIC_COACH_API_URL` is left out (the app treats a missing value like an empty one: coach not configured).

```bash
npx eas-cli@latest whoami
npx eas-cli@latest init --non-interactive --force   # project @hiram024/ai-gym-app; keep only extra.eas.projectId and owner
npx eas-cli@latest build -p android --profile preview --no-wait --non-interactive
```

`eas init` also wrote `ios.infoPlist: {}` and `extra.router.asyncRoutes` into `app.json`; both were removed (the
router value already comes from the plugin). EAS created and keeps the Android keystore. Each build took about
20–30 minutes on the free tier.

The first APK (build `db1a0af9`) crashed right after sign-in once the account had a workout from today or yesterday:
`TypeError: undefined cannot be used as a constructor` in `postDay` (History feed) — Hermes on Android has no
`Intl.RelativeTimeFormat`. Fixed in `a0f44b1` with a fallback and tests; the delivered APK is build `a10e249e`.

Installed on the Galaxy A25 (Android, `R5CX239K4BE`) with `adb install -r`, **no `adb reverse`**, normal internet:
sign-up, onboarding, a workout from a routine with the rest timer, finish, celebrations and summary (+100 XP
"confirmed") all worked; upgrading over the crashing build kept the locally saved workout. `structuredClone` in
`history-screen.tsx` (editing a finished session) was then tested on that APK with `adb logcat`: History, a
finished workout, Edit workout, reps 8 → 10, Save changes — no crash, the change saved. It is replaced anyway
by a JSON copy (section 8), so the edit does not depend on that global.

Fallback only if EAS fails: local release build after installing, with `sdkmanager`, a CMake whose ninja is 1.12
or newer (O-13). Not needed.

## 6. Cross-platform check — verified 2026-12-08

One account (`aigym.entrega.1208@example.com`, created on the web):

| Step | Android APK | Web (pages.dev) | Windows .exe |
| --- | --- | --- | --- |
| Routine "Rutina desde Windows" created in the Windows app | appears under My routines after a fresh sign-in | — | created and saved |
| Workout finished on the APK from that routine (+100 XP confirmed) | summary | in Recent activity; level 2, 100 / 250 XP | in Recent activity; level 2, 100 / 250 XP; level-up celebration shown once |
| Two free workouts finished on the web earlier | counted in level and week (1 / 3 days) | — | in Recent activity |

Screenshots for the README: `docs/images/android-resumen.png`, `docs/images/web-inicio.png`,
`docs/images/windows-inicio.png`.

## 7. GitHub Release

```bash
gh release create v1.0.0 --target main --title "AI Gym App 1.0.0" \
  --notes "Web: https://ai-gym-app-curso.pages.dev. Android APK and Windows installer attached." \
  AI-Gym-App-1.0.0.apk desktop/release/AI-Gym-App-Setup-1.0.0-x64.exe
```

`--target main` matters: the repository's default branch is not `main`.

## 8. Rebuild 2026-12-08: coach hidden, session edit without `structuredClone`

User decision D-39: with no coach service configured (`EXPO_PUBLIC_COACH_API_URL` unset, as in all three
delivery builds), the Coach tab and its entry points are hidden; the app shows four tabs. Same release, same
links: rebuild all three from the new `main`, then replace the assets.

1. APK: `npx eas-cli@latest build -p android --profile preview`, then `adb install -r` and check sign-in, four
   tabs, editing a finished workout and a quick workout.
2. Web: export as in section 2, deploy as in section 3 (copy with `assets/vendor`). Check the bundle points at
   `tueznndzxhloxncwnclz` and not `127.0.0.1:54321`, four tabs at 390 px, a four-section rail at 1440 px,
   `crossOriginIsolated`, clean console.
3. Windows: `npm run dist:win` in `desktop/` with that export; install and check four tabs.
4. Replace the assets in the same release:

```bash
gh release upload v1.0.0 AI-Gym-App-1.0.0.apk desktop/release/AI-Gym-App-Setup-1.0.0-x64.exe --clobber
```

Results (rebuilt from `ca10b98`, the merge of PR #6):

| Build | Result |
| --- | --- |
| Android APK, EAS build `5ff34858` (about 24 min) | installed over v1.0.0 with `adb install -r` on the Galaxy A25: four tabs (Home, Workouts, Community, Progress), no coach suggestion on Train, no training-profile link in settings; a finished workout edited (reps 10 → 12) and saved with no crash and a clean `logcat`; a quick workout (bench press 95 lb × 5) finished with "+100 XP confirmed" and the level-3 celebration; sign-out and sign-in work |
| Web, Cloudflare Pages deployment `a181b27c` | bundle points at `tueznndzxhloxncwnclz`, not `127.0.0.1:54321`; COOP/COEP on `/` and `/progress`; `crossOriginIsolated`; four tabs in the bottom bar at 390 px and a four-section rail at 1440 px; requests only to the site and Supabase; no console errors |
| Windows installer | built from the same export, installed with `/S`: four-section rail, `crossOriginIsolated`, no console errors |

The README screenshots `docs/images/web-inicio.png` and `docs/images/windows-inicio.png` were replaced (the old ones
showed the Coach tab); `android-resumen.png` shows no tabs and stays.


## 9. Coach service on Vercel (O-09) — deployed 2026-12-08

Free hosting: Vercel Hobby (Python functions, up to 300 s per request; the coach budget is 90 s, `vercel.json` sets
`maxDuration` 120). Cloudflare Containers was dropped because it needs the paid Workers plan. The Vercel project root
is `services/coach-api`: `index.py` exposes `app`, dependencies come from `pyproject.toml`, the exercise catalog ships
inside the package (`coach_api/assets/`, kept identical to the app's copy by `tests/test_catalog_copy.py`), and
`.vercelignore` keeps `.env`, `.venv` and tests out of the upload. **Verified locally:** `uvicorn index:app` answers
`/health` with `providerConfigured: true` and 1324 exercises. Hobby is for non-commercial use, which fits the course.

**Deployed 2026-12-08:** project `coach-api`, production URL **https://coach-api-cyan.vercel.app**. Checked: `/health` 200 with
1324 exercises; no token and an invalid token both 401 (verified against hosted Supabase Auth); CORS preflight allowed
for the Pages site and `aigym://app`, refused (400) for any other origin; `.env.local` is not served. The five Config
variables and the `OPENAI_API_KEY` Secret (set by the user) are in place; after the redeploy `/health` reports
`providerConfigured: true`. The project is `coach-api`, the one the main checkout is linked to.

The `coach-api` project is connected to the GitHub repo with Root Directory `services/coach-api`: every push to
`main` deploys production and every PR branch gets a preview, so the CLI `deploy` above is only needed for manual
deploys.

```bash
cd services/coach-api
npx vercel@66.6.0 login
npx vercel@66.6.0 link --yes --project coach-api
# Public values (Config):
npx vercel@66.6.0 env add SUPABASE_URL --environment production --value https://tueznndzxhloxncwnclz.supabase.co --no-sensitive --yes
npx vercel@66.6.0 env add SUPABASE_ANON_KEY --environment production --value <anon key from app/eas.json> --no-sensitive --yes
npx vercel@66.6.0 env add COACH_PROVIDER --environment production --value openai --no-sensitive --yes
npx vercel@66.6.0 env add OPENAI_MODEL --environment production --value gpt-6-luna --no-sensitive --yes
npx vercel@66.6.0 env add COACH_CORS_ORIGINS --environment production --value "https://ai-gym-app-curso.pages.dev,aigym://app" --no-sensitive --yes
# Secret: no --value, so the key is typed at the prompt and never lands in shell history.
npx vercel@66.6.0 env add OPENAI_API_KEY --environment production --sensitive
npx vercel@66.6.0 deploy --prod      # prints the production URL
curl https://<deployment-host>/health    # providerConfigured: true, catalogSize: 1324
```

Set a monthly spend limit in the OpenAI dashboard (O-08); the database caps stay (10 requests/hour per user,
200/day). A changed env var applies to the next deployment.

Then turn the coach on in the clients (D-39): set `EXPO_PUBLIC_COACH_API_URL=https://<deployment-host>` in the web
export (section 2) and redeploy Pages, add it to `build.preview.env` in `app/eas.json` and rebuild the APK, and rebuild
the Windows installer from the new export. Check with `app/maestro/04-coach-approval.yaml`.
