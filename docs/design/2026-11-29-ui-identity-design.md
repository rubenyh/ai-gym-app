# Design: premium visual identity + vertical slice (Home → train → celebrate)

Status: approved by the user, 2026-11-29. Requirements: GAME-01/02, SESSION-01..04, PROGRESS-01, NFR-01/06.
Milestone: M7 (polish). Decision record: D-36 in [DECISIONS.md](../planning/DECISIONS.md).

## Intent

The operational app (M0–M7) is done; the interface is still close to the Expo template (black/white theme in
`app/src/constants/theme.ts`, a `●` placeholder pet and a "C" coach in `app/src/components/characters/characters.tsx`,
English-only copy, no Lottie). The goal is *the* gym app: between Hevy (serious, fast logging) and Duolingo
(characters that react, celebrations), but more premium and clean, crafted down to the smallest detail, and
following iOS, Android and desktop/web conventions. First deliverable: a minimal design system plus the main
flow finished end to end; the rest of the screens follow afterwards.

## User decisions (2026-11-29)

- **Coach = the bearded character from the user's reference image** (royal-blue shirt with a white diagonal
  stripe, navy trousers, blue/white sneakers; poses: hands on hips, notebook, arms crossed, flex, celebration jump).
- **Pet = a gym creature** (e.g. a kettlebell or dumbbell with a face) that grows at levels 1/5/10/20. Coach and
  pet remain distinct identities (GAME-02 unchanged).
- **The `.riv` files are made by the user or a designer in the Rive editor.** Engineering defines the contract,
  integrates it, builds the static fallback and tests it.
- **The reference image is reference only**: it is not committed; its style is described here.
- **Approach B: vertical slice** (tokens + minimal components + main flow complete, reviewed with Playwright).
- **Language: Spanish + English**, following the device language. Only the app's own copy this round.
- **Server-decided celebrations play only once confirmed** (see Summary below).

## Approaches considered

- A. Full design system first, then all 34 screens in order — orderly, slow to feel the result.
- **B. Vertical slice (chosen)** — the user sees and tunes the feel on the most important flow; what is learned
  feeds the system; small risk of retouching tokens later.
- C. UI library (Tamagui/NativeWind/Unistyles) — rejected: app-wide dependency, and premium comes from bespoke
  details, not a library.

## Goals, non-goals, anti-goals

- Goals: recognizable identity; logging a set stays instant; celebrations feel earned; each platform feels native;
  light and dark; accessible (WCAG AA contrast, reduced motion, screen readers).
- Non-goals (this round): redesigning the other ~28 screens (they only inherit base tokens), final art or `.riv`
  authoring, XP/backend rule changes, manual language picker, web deployment, translating catalog data.
- Anti-goals: animation that delays saving a set or blocks input; guilt-driven gamification (no daily streak with
  penalties — the "streak" is **weeks** met, per existing rules); cartoonish/oversaturated look; text failing contrast.

## Visual identity (from the reference)

- Base palette (builder tunes exact values with AA checks):
  - `brand` royal blue ~#2447D6 (primary action); `brandDeep` for the 3D button ledge.
  - `ink` navy ~#23264F (primary text in light; base background in dark with a deeper variant).
  - `canvas` very light lavender ~#EEE9FB (light background); `surface` white for cards.
  - `warm` skin/amber ~#F2A65E (XP, energy, celebration accents); `success`, `danger`, `muted`.
  - Premium rule: one strong accent per screen; generous whitespace; short, soft shadows.
- Typography: one rounded OFL font via `@expo-google-fonts/*`, bundled locally (600–900 for titles, regular/semibold
  for body; tabular numerals in the logger). Exact family is the builder's call (e.g. Nunito); license recorded in
  `app/assets/fonts/ATTRIBUTION.md`.
- Shape: radii 12/16/24; Duolingo-style buttons with a 4 px bottom ledge (`brandDeep`) that sinks on press
  (Reanimated, short spring); cards with a subtle 2 px border instead of heavy shadows.
- Icons: SF Symbols on iOS, Material Symbols on Android (`app/src/navigation/tabs.ts`); the current web equivalent
  in `app-tabs.web.tsx`.

## Minimal design system (new)

- `app/src/design/tokens.ts`: colors (light/dark), typography, spacing (reuse the `Spacing` scale), radii,
  elevation, **motion** (durations 120/220/400 ms, springs `press`/`pop`/`celebrate`, easings).
  `app/src/constants/theme.ts` re-exports from it so `ThemedText`/`ThemedView` and unmigrated screens inherit the
  palette without breaking.
- `app/src/design/motion.ts`: Reanimated `Keyframe`s for card entrance, number pop, button sink; everything goes
  through `useReducedMotion()` → instant or fade.
- `app/src/design/haptics.ts`: wrapper over `expo-haptics` (selection on set complete, success on finish, light
  impact on primary button); no-op on web by default; never awaited.
- Components in `app/src/components/ui/`: `PressableButton` (primary/secondary/ghost, 3D, Android ripple, web
  hover/focus, min 44/48 pt), `Card`, `Chip`, `XpBar` (animated fill), `ProgressRing` (weekly goal), `StatTile`,
  `ListRow`. They gradually replace `form.tsx`/`layout.tsx` (old exports kept until the rest migrates).

## Characters (Rive contract)

- Expected files: `app/assets/rive/coach.riv`, `app/assets/rive/pet.riv`. Until they exist, the static fallback
  is used; the sample `rating.riv` stops being used on these screens.
- **Data binding (View Models), not state-machine inputs**: the installed native runtime
  (`@rive-app/react-native` 0.5.x) throws on `setNumberInputValue`/`triggerInput`; the current pet already uses
  `useViewModelInstance` + `useRiveNumber` (`rive-pet.tsx`). Each `.riv` exposes one View Model per character.
- Coach: artboard `Coach`, View Model `CoachVM`; `mood` (number: 0 idle/hands on hips, 1 thinking/notebook,
  2 stern/arms crossed, 3 proud/flex, 4 celebrating/jump), `talking` (boolean), `celebrate` and `tap` (triggers).
- Pet: artboard `Pet`, View Model `PetVM`; `stage` (1–4 from the thresholds in
  `app/src/domain/reward-rules.v1.json`, never hard-coded in UI), `mood` (0 idle, 1 happy, 2 celebrating),
  triggers `celebrate`, `tap`. The builder confirms in `node_modules/@rive-app/react-native` and
  `@rive-app/react-canvas` (web) which hooks exist for boolean/trigger properties before freezing the contract.
- The contract is documented in `docs/architecture/CHARACTERS.md` (for whoever builds the `.riv`) and typed in
  `app/src/components/characters/contract.ts`; native (`rive-pet.tsx`) and web (`rive-pet.web.tsx`) share types.
- Static fallback (required, NFR-06): original provisional SVGs in the palette (simplified bearded coach with the
  striped shirt; kettlebell creature in 4 sizes), rendered with `expo-image`. Original work, not a copy of the
  reference. Also used with reduced motion or when Rive fails. Animation projects state; it never owns it.
- State → mood: Home, not trained today = idle; during a workout = coach `talking` for tips (if any);
  summary = pet `celebrate` + coach `mood=3`.
- **PRs celebrate on the summary only**: `detectNewPrs` runs in `summary-rewards.tsx` over full history; running it
  on each set completion would break NFR-01 and the "20 logger writes → 0 history reads" test. Completing a set =
  pop + haptic, no live "record" moment.

## Lottie (authored, non-interactive)

- `lottie-react-native` via `npx expo install`; the builder confirms the web peer package required for SDK 58
  (the versioned Lottie page returned 404; use the unversioned docs page).
- Slice animations: level-up/XP, badge unlocked, weekly goal met (week, not day), PR. Provisional: simple original
  JSON in the palette under `app/assets/lottie/` with ATTRIBUTION; replaceable.
- Reduced motion → static final frame + text. Never blocks navigation (tap to skip).

## Vertical slice (screens)

1. Tab shell: `app/src/components/app-tabs.tsx` (NativeTabs in brand colors; iOS glass, Android Material) and
   `app-tabs.web.tsx` (bottom bar when narrow; **side rail ≥ 1024 px** on desktop, hover/focus).
   `active-session-bar.tsx` restyled.
2. Home — `app/src/features/progress/home-screen.tsx`: greeting + pet as hero, level `XpBar`, weekly
   `ProgressRing`, "Today" card (planned routine / resume / empty workout) with a 3D button, small coach with a
   contextual line. Reuses `useProgressData`, `weeklyConsistency`, `useStartSession`.
3. Logger — `app/src/features/workouts/logger-screen.tsx`, `set-row.tsx`: dense, clear Hevy-like rows; completing a
   set = check pop + haptic (never waits for animation or network); visual rest timer (existing persisted
   deadline); web keyboard shortcuts (Enter completes, Tab advances).
4. Summary + celebration — `app/src/features/workouts/summary-screen.tsx`,
   `app/src/features/progress/summary-rewards.tsx`: totals → XP counting up (provisional, marked "pending" as today)
   → detected PRs → pet and coach celebrating.
   **Server-decided celebrations only once confirmed.** Badges, weekly goal and level-up celebrate when the server
   reward summary confirms them: on the summary itself if it arrives in time (online), otherwise on the next Home
   visit. A local per-account "celebrations seen" record (stable key per reward event/badge/week/level) prevents
   repeats. Nothing unconfirmed is celebrated, so a downward server correction never needs reverting. No new
   client reward logic (D-03). Persistence lives in per-account SQLite (not Zustand); details are the builder's.

## i18n

- `expo-localization` + a small own module `app/src/i18n/` (typed `es.ts`/`en.ts` dictionaries, `t()` with
  interpolation, plurals via `Intl.PluralRules`, `en` fallback). No extra library.
- This round translates the slice screens; unmigrated screens stay English (temporary mix accepted for the
  prototype). **App copy only**: buttons, titles, badges, pet stages, coach/UI messages. Catalog exercise names and
  server error messages stay English. Dates/numbers via `Intl` for the locale; units follow the existing setting.

## Platforms

- iOS: NativeTabs/glass, large titles where fitting, swipe-back, rich haptics, Dynamic Type.
- Android: edge-to-edge, ripple + 3D sink, back/predictive back, Material Symbols, system font scale.
- Desktop/web: hover, visible focus, pointer cursor, shortcuts, max width + side rail ≥ 1024 px, no third-party
  network dependencies (fonts served locally; D-35 forbids third-party scripts).

## Left to the builder

Exact color values (with AA checks), the concrete font, fine curves, provisional SVG shapes, provisional Lottie
JSON content, coach lines, commit order.

## Docs to update

`docs/planning/DECISIONS.md` (D-36; O-03 partly defined), `docs/product/SCREENS_AND_FLOWS.md` (visual design line),
`docs/architecture/CHARACTERS.md` (new), `CONTRIBUTING.md` command table if a script is added. New dependencies:
`expo-haptics`, `expo-localization`, `lottie-react-native` (+ web peer), `@expo-google-fonts/*`, all via
`npx expo install`; no new environment variables.

## Verification

- `npm run typecheck`, `npm run lint`, `npm test` (update RNTL for home/logger/summary/characters; new tests: token
  AA contrast, `t()` es/en/fallback, state → Rive property mapping, reduced-motion fallback, set completion not
  awaiting animation/haptics, celebration queue: offline → confirmation → shown once on Home; downward correction
  does not celebrate; account switch does not mix queues).
- Playwright (MCP) against `npx expo start --web --port 8081` and the local stack (`supabase start`,
  `scripts/supabase-ready.sh`): full flow Home → train → 2 sets → finish → celebration at 390×844, 820×1180,
  1440×900; light/dark; reduced motion; es/en; screenshots for user review; no horizontal scroll; visible keyboard
  focus; clean console.
- Not verifiable here: iOS/Android on device (O-13/O-06), final Rive (depends on the `.riv`). Reported as such.

## Environment prerequisite

Drive C: hit 0 bytes free during planning (6.6 GB free when this was written). Installs, Metro web and Playwright
screenshots need space; check `df -h /c` before starting and stop if it drops below ~3 GB.
