import { rules } from '@/features/gamification/rules';

/*
 * Rive contract shared by the native and web runtimes (docs/architecture/CHARACTERS.md). Characters are driven
 * only through View Model data binding, never state-machine inputs. Animation projects game state; it never
 * owns it (NFR-06).
 */

export const COACH_MOOD = { idle: 0, thinking: 1, stern: 2, proud: 3, celebrating: 4 } as const;
export type CoachMood = keyof typeof COACH_MOOD;

export const PET_MOOD = { idle: 0, happy: 1, celebrating: 2 } as const;
export type PetMood = keyof typeof PET_MOOD;

export const RIVE_CONTRACT = {
  coach: { artboard: 'Coach', viewModel: 'CoachVM', numbers: ['who', 'mood'], booleans: [], triggers: ['celebrate', 'tap'] },
  pet: { artboard: 'Pet', viewModel: 'PetVM', numbers: ['who', 'stage', 'mood'], booleans: [], triggers: ['celebrate', 'tap'] },
} as const;

export type CharacterKind = keyof typeof RIVE_CONTRACT;

export type RiveValues = { numbers: Record<string, number>; booleans: Record<string, boolean> };

export type CharacterState =
  | { kind: 'coach'; who: number; mood: CoachMood }
  | { kind: 'pet'; who: number; stage: number; mood: PetMood };

/** Pet stage as a 1-based index into `rules.petStageLevels` (count comes from the rules, never hard-coded). */
export function clampPetStage(stage: number): number {
  if (!Number.isFinite(stage)) return 1;
  return Math.min(Math.max(Math.round(stage), 1), rules.petStageLevels.length);
}

/** Coaches: 0 Marco, 1 Vale, 2 Don Toño. Pets: 0 Roco, 1 Toby, 2 Brote. Unknown values fall back to 0. */
export const CHARACTER_COUNT = 3;

export function clampWho(who: number): number {
  return Number.isInteger(who) && who >= 0 && who < CHARACTER_COUNT ? who : 0;
}

/** Character state → the View Model property values listed in `RIVE_CONTRACT`. */
export function riveValues(c: CharacterState): RiveValues {
  if (c.kind === 'coach') return { numbers: { who: clampWho(c.who), mood: COACH_MOOD[c.mood] }, booleans: {} };
  return { numbers: { who: clampWho(c.who), stage: clampPetStage(c.stage), mood: PET_MOOD[c.mood] }, booleans: {} };
}
