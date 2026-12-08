# Release runbook: hosted backend, web, Android APK, Windows installer

Course delivery (due 2026-12-08). Steps in order. **Verified** marks commands run on this repo on 2026-12-07;
everything else is the planned command and has not been run yet. Work in `C:\dev\gym` (outside OneDrive, see
[SETUP.md](SETUP.md)) on an up-to-date `main`.

Account steps (Supabase, Expo, Netlify sign-ups and logins, the database password) are done by the user in the
terminal or the dashboard. Never paste a password or a secret key into a chat, a file or the repo. The project URL
and the anon/publishable key are public by design and are the only values the builds need.

## 1. Hosted Supabase (closes O-14) — done 2026-12-08

Project `ai-gym-app`, ref `tueznndzxhloxncwnclz`, region `us-west-1`. API URL `https://tueznndzxhloxncwnclz.supabase.co`;
the public anon key is in `app/eas.json`. The 11 migrations were applied with `npx supabase@2.75.0 db push`, and
`migration list` shows local and remote equal. With the anon key, `profiles` is denied, as expected, and the Auth
settings answer. **Use CLI 2.75.0 for remote commands:** CLI 3.x rejects `supabase/config.toml` ("inbucket ... is no
longer supported"). Pending in the dashboard: the Auth settings in step 3 below.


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
   - **Authentication → URL Configuration:** Site URL = the Netlify URL from step 3. Additional redirect URLs: `aigym://**` and `<netlify-url>/**`.
   - Google sign-in stays unconfigured; the README says so.
4. **Settings → API:** copy the Project URL and the anon (or publishable) key.

## 2. Web export — verified (with placeholder values)

From `app/`, pass the hosted values explicitly. Explicit variables override a local `app/.env`, so a local URL can
never end up in the build:

```bash
rm -rf dist
EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co \
EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon-or-publishable-key> \
EXPO_PUBLIC_COACH_API_URL= \
npx expo export -p web
```

Output: `app/dist` (about 15 MB). It includes `_headers` (COOP `same-origin`, COEP `credentialless`) and `_redirects`
(SPA fallback) from `app/public/`.

## 3. Netlify deploy — not run

```bash
npm install -g netlify-cli
netlify login
netlify deploy --prod --dir dist          # from app/; create a new site when asked
```

Check on the HTTPS URL in Chrome:
- `crossOriginIsolated === true` in the console;
- sign up and sign in work;
- start and finish a workout;
- the console shows no errors.

Then set the Site URL in Supabase (step 1.3).

## 4. Windows installer — verified (with placeholder values)

From `desktop/`, after step 2 (it copies `app/dist`):

```bash
npm ci
node node_modules/electron/install.js     # downloads the Electron binary if npm skipped it
npm run dist:win                           # copy-web + electron-builder --win nsis --x64
```

Output: `desktop/release/AI-Gym-App-Setup-1.0.0-x64.exe` (about 126 MB, unsigned).

Verified 2026-12-07, with the dev shell and with the packaged `release/win-unpacked` app:
- it loads `aigym://app/sign-in`;
- `crossOriginIsolated` is true, `SharedArrayBuffer` exists and the OPFS root opens;
- the sign-in screen renders.

That build used placeholder Supabase values: **rebuild after step 2 with the hosted values.** Then install it the
way a user would (run the .exe and accept SmartScreen's "Run anyway") and sign in.

## 5. Android APK with EAS Build — not run

1. In `app/eas.json`, profile `preview`, replace `REPLACE-WITH-PROJECT-REF` and `REPLACE-WITH-ANON-OR-PUBLISHABLE-KEY` with the hosted values. Leave `EXPO_PUBLIC_COACH_API_URL` empty.
2. From `app/`:
   ```bash
   npx eas-cli@latest login
   npx eas-cli@latest init                   # links the Expo project; writes extra.eas.projectId into app.json
   npx eas-cli@latest build -p android --profile preview
   ```
   The free tier queues builds; start this early. EAS generates and keeps the Android keystore.
3. Download the `.apk` from the build page. Install it on the test phone (Galaxy A25, `adb install <file>.apk` or
   open the file on the phone) and sign in using normal internet, without `adb reverse`.
4. Fallback only if EAS fails: local release build after installing, with `sdkmanager`, a CMake whose ninja is 1.12
   or newer (O-13).

## 6. Cross-platform check (the delivery's key evidence)

With **one** account:
1. Finish a workout on the APK; it appears with its XP on the web and in the Windows app.
2. Create a routine in the Windows app; it appears on the phone.

Take a screenshot of each platform for the README and the slides.

## 7. GitHub Release

```bash
gh release create v1.0.0 --title "AI Gym App 1.0.0" \
  --notes "Web: <netlify-url>. Android APK and Windows installer attached." \
  AI-Gym-App-1.0.0.apk desktop/release/AI-Gym-App-Setup-1.0.0-x64.exe
```

Then replace `PENDIENTE_URL_WEB` and `PENDIENTE_URL_RELEASE` in the root README, and remove its notice.
