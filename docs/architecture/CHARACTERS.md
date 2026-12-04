# Characters: Rive contract (for the Rive designer)

Status: contract frozen 2026-11-29 (UI identity slice, [design spec](../superpowers/specs/2026-11-29-ui-identity-design.md#characters-rive-contract); decision D-36). Requirements: GAME-02, NFR-06.
Code: [`app/src/components/characters/contract.ts`](../../app/src/components/characters/contract.ts) (source of
truth for the names below), static art in `coach-art.tsx` / `pet-art.tsx`, runtime adapters in
`rive-character.tsx` (Android/iOS) and `rive-character.web.tsx` (web).

The app has two characters with separate identities: the **coach** (a bearded trainer in a royal-blue shirt with a
white diagonal stripe, navy trousers, blue/white sneakers) and the **pet** (a kettlebell gym creature that grows).
You build one `.riv` file per character in the Rive editor. The app only *projects* game state onto the character:
it sets View Model properties and fires triggers. The character never decides anything (no XP, no levels).

## How the app drives the file

- **Data binding only.** The app writes View Model properties. It never uses state-machine inputs: the native
  runtime (`@rive-app/react-native` 0.5.x) throws on them. Wire every state-machine condition to the View Model
  properties below, not to inputs.
- **One state machine per artboard.** Native plays the artboard's default state machine; web plays the artboard's
  first state machine. Keep exactly one so both platforms run the same one.
- The app binds the View Model by name (`CoachVM` / `PetVM`), using its default instance. Set sensible defaults
  in that instance (coach `mood` 0, pet `stage` 1).
- Property names are case-sensitive and must match exactly.

## Coach: `coach.riv`

| Item | Value |
| --- | --- |
| Artboard | `Coach` |
| View Model | `CoachVM` |
| `mood` (number) | `0` idle (hands on hips) · `1` thinking (holding a notebook) · `2` stern (arms crossed) · `3` proud (flexing) · `4` celebrating (jump) |
| `talking` (boolean) | `true` while the coach is speaking a tip (mouth movement); `false` otherwise. Reserved: the app never sets it to `true` yet (no screen shows spoken tips), so the file must work with it always `false` |
| `celebrate` (trigger) | one-shot celebration burst, fired on top of the current mood. Not fired by any screen yet (the wrapper supports it via `celebrateSignal`) |
| `tap` (trigger) | the user tapped the coach: a small reaction (wave, nod) |

Where the app uses it: Home (small coach next to a one-line tip, `idle`), the Coach tab (`thinking` while a
draft is being generated, otherwise `idle`), the workout summary (`proud`), and the celebration overlay (`celebrating`, for badge and weekly-goal celebrations; it shows over the summary and over Home, and level and pet-stage celebrations show the pet instead). The logger shows no coach, so `talking` is not driven by anything.

## Pet: `pet.riv`

| Item | Value |
| --- | --- |
| Artboard | `Pet` |
| View Model | `PetVM` |
| `stage` (number) | `1`–`4`: the growth stage. Stages come from `petStageLevels` in `app/src/domain/reward-rules.v1.json` (today levels 1 / 5 / 10 / 20). The app clamps to that range. Each stage should look visibly bigger and stronger. |
| `mood` (number) | `0` idle · `1` happy (trained today) · `2` celebrating |
| `celebrate` (trigger) | one-shot celebration. Wired today only on the workout summary pet (`mood` `2`): fired once after the screen mounts, or, if `pet.riv` is still loading then, once after it has loaded and the View Model instance is bound. Never repeated on re-render; under reduced motion or static art the drawing pops instead. Level-up and new-stage celebrations are not wired to it (the celebration overlay shows the pet in `mood` `2`) |
| `tap` (trigger) | the user tapped the pet: a small reaction (bounce, blink) |

Stage names shown in the app (not in the file): Spark, Rookie, Lifter, Titan (Spanish: Chispa, Novato, Forzudo,
Titán). If the rules gain a stage, the app sends the new number; add art for it and a name key `pet.stageN`.

## Display sizes

Both characters are drawn in a **square** frame with `Fit.Contain`, so make the artboards square (for example
512 × 512) with a little padding, and keep the feet/base near the bottom edge.

| Character | Shown at (points / CSS px) |
| --- | --- |
| Pet | 160 by default (Achievements); 180 as the Home hero, 120 on the workout summary, 200 in the celebration overlay |
| Coach | 96 by default (Coach tab, workout summary); 64 beside the tip on Home, 200 in the celebration overlay |

Details must read at 64 px. Both appear on light (`#EEE9FB`) and dark (`#12142E`) backgrounds, so avoid outlines
that vanish on either.

## Reduced motion and fallbacks

The app shows the built-in static drawing instead of the Rive file when:

- the file is not registered yet (see below),
- the device's reduce-motion setting is on,
- the screen asks for a still image (for example Home while it is not in focus),
- anything goes wrong: the file fails to load, the `CoachVM` / `PetVM` View Model is missing, or the view reports
  an error.

So a missing or broken file never blocks the app. Do not rely on Rive for information: the stage and mood are
always available as text and accessibility labels outside the file. A missing *property* or trigger is not an
error: the app keeps the animation and that property simply has no effect (native logs a warning), so check every
name against the tables above.

## Delivering a file

1. Export the `.riv` and save it as `app/assets/rive/coach.riv` or `app/assets/rive/pet.riv`.
2. Add a row to `app/assets/rive/ATTRIBUTION.md` (author, license, date).
3. Make the one-line change in `app/src/components/characters/assets.ts`, replacing `null` for that character:

   ```ts
   export const RIVE_FILES: { coach: number | null; pet: number | null } = { coach: require('@/assets/rive/coach.riv'), pet: null };
   ```

4. Rebuild the development build (native) or restart `npx expo start --web`, then check every `mood`/`stage`
   value, `talking`, and both triggers on Android, iOS and web.

## Platform notes (checked 2026-11-29 in `node_modules`)

| Platform | Runtime | Number | Boolean | Trigger |
| --- | --- | --- | --- | --- |
| Android / iOS | `@rive-app/react-native` 0.5.18 | `useRiveNumber(path, instance)` | `useRiveBoolean(path, instance)` | `useRiveTrigger(path, instance, { onTrigger? })` |
| Web | `@rive-app/react-canvas` 4.38.1 | `useViewModelInstanceNumber(path, instance)` | `useViewModelInstanceBoolean(path, instance)` | `useViewModelInstanceTrigger(path, instance, { onTrigger? })` |

All three property kinds exist on both platforms, so the full contract applies everywhere. Limits found:

- Web plays the first linear animation unless a state machine is named; the adapter switches to the artboard's
  first state machine before binding (hence "one state machine per artboard").
- Web cannot report a missing property; native reports it without failing. Neither falls back to static art for a
  missing property, only for a missing file, View Model or view error.
- The web runtime (`rive.wasm`) is bundled with the app; no Rive CDN is used (no third-party requests on web).
- The sample `rating.riv` (MIT, see `app/assets/rive/ATTRIBUTION.md`) is only used by the developer screen
  `/dev/verify`, never for the coach or pet.
