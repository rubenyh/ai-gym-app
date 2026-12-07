# Characters: Rive contract (for the Rive designer)

Status: contract frozen 2026-11-29 (UI identity slice, decision D-36); `who` added and `talking` removed 2026-12-06 for the cream and sage redesign (3 coaches, 3 pets chosen in "Tu equipo"). Requirements: GAME-02, NFR-06.
Code: [`app/src/components/characters/contract.ts`](../../app/src/components/characters/contract.ts) (source of
truth for the names below), static SVG art in `app/assets/characters/` (mapped in `assets.ts`), runtime adapters in
`rive-character.tsx` (Android/iOS) and `rive-character.web.tsx` (web).

The user picks one of three **coaches** and one of three **pets** (stored privately in `user_settings`, `coach_who` / `pet_who`; other accounts cannot read them).
Style: flat, no outline, big head, expressive eyes, thick arms, one darker shade for shadows. The static SVGs in
`app/assets/characters/` are the guide for shape, colour and pose, and the reduced-motion / Rive-failure fallback.

| `who` | Coach | Pet (stages 1 → 4, levels 1 / 5 / 10 / 20) |
| --- | --- | --- |
| 0 | Marco: beard, sage T-shirt with a cream diagonal stripe, medium skin. Strength, direct | Roco, an atlas stone: pebble → stone → rock → atlas (the moss grows and flowers) |
| 1 | Vale: ponytail with an ochre band, dark top, sage leggings, brown skin. Consistency, technique | Toby, a dog: puppy → Toby (ribbon) → Toby Pro (bandana) → Champion (medal) |
| 2 | Don Toño: grey hair, moustache, glasses, sage polo, light skin. Patience, health | Brote, a potted plant: seed → sprout → plant (with a small dumbbell) → flower |

No pet ever gets hurt, wilts or shrinks. Changing coach or pet never resets level or XP.
You build one `.riv` file per character in the Rive editor. The app only *projects* game state onto the character:
it sets View Model properties and fires triggers. The character never decides anything (no XP, no levels).

## How the app drives the file

- **Data binding only.** The app writes View Model properties. It never uses state-machine inputs: the native
  runtime (`@rive-app/react-native` 0.5.x) throws on them. Wire every state-machine condition to the View Model
  properties below, not to inputs.
- **One state machine per artboard.** Native plays the artboard's default state machine; web plays the artboard's
  first state machine. Keep exactly one so both platforms run the same one.
- The app binds the View Model by name (`CoachVM` / `PetVM`), using its default instance. Set sensible defaults
  in that instance (`who` 0, coach `mood` 0, pet `stage` 1).
- Property names are case-sensitive and must match exactly.

## Coach: `coach.riv`

| Item | Value |
| --- | --- |
| Artboard | `Coach` |
| View Model | `CoachVM` |
| `who` (number) | `0` Marco · `1` Vale · `2` Don Toño |
| `mood` (number) | `0` idle (hands on hips) · `1` thinking (holding a notebook) · `2` stern (arms crossed) · `3` proud (flexing) · `4` celebrating (jump) |
| `celebrate` (trigger) | one-shot celebration burst, fired on top of the current mood. Not fired by any screen yet (the wrapper supports it via `celebrateSignal`) |
| `tap` (trigger) | the user tapped the coach: a small reaction (wave, nod) |

Where the app uses it: Home (small coach next to a one-line tip, `idle`), the Coach tab (`thinking` while a
draft is being generated, otherwise `idle`), the workout summary (`proud`), and the celebration overlay (`celebrating`, for badge and weekly-goal celebrations; it shows over the summary and over Home, and level and pet-stage celebrations show the pet instead).

## Pet: `pet.riv`

| Item | Value |
| --- | --- |
| Artboard | `Pet` |
| View Model | `PetVM` |
| `who` (number) | `0` Roco · `1` Toby · `2` Brote |
| `stage` (number) | `1`–`4`: the growth stage. Stages come from `petStageLevels` in `app/src/domain/reward-rules.v1.json` (today levels 1 / 5 / 10 / 20). The app clamps to that range. Each stage should look visibly bigger and stronger. |
| `mood` (number) | `0` idle · `1` happy (trained today) · `2` celebrating |
| `celebrate` (trigger) | one-shot celebration. Wired today only on the workout summary pet (`mood` `2`): fired once after the screen mounts, or, if `pet.riv` is still loading then, once after it has loaded and the View Model instance is bound. Never repeated on re-render; under reduced motion or static art the drawing pops instead. Level-up and new-stage celebrations are not wired to it (the celebration overlay shows the pet in `mood` `2`) |
| `tap` (trigger) | the user tapped the pet: a small reaction (bounce, blink) |

Animation (all characters): idle breathing over 2.4 s (scale 1 → 1.03) and a blink every 3–5 s; `tap` squashes and
bounces (spring `pop`); `celebrate` jumps with 3 ochre sparkles (spring `celebrate`); a new pet stage grows in 600 ms.

Stage names shown in the app (not in the file), per pet: Roco: Guijarro, Canto, Roca, Atlas (English: Pebble, Stone,
Rock, Atlas); Toby: Cachorro, Toby, Toby Pro, Campeón (Puppy, Toby, Toby Pro, Champion); Brote: Semilla, Brote,
Planta, Flor (Seed, Sprout, Plant, Flower). If the rules gain a stage, the app sends the new number; add art for it
and name keys `pet.{who}.stageN`.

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
   value for every `who`, and both triggers on Android, iOS and web.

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
