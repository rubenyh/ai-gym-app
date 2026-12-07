import type { MessageKey, Translate } from '@/i18n';

import { clampPetStage, clampWho } from './contract';

/** Proper names, the same in every language. */
const COACH_NAMES = ['Marco', 'Vale', 'Don Toño'];
const PET_NAMES = ['Roco', 'Toby', 'Brote'];

export const coachName = (who: number) => COACH_NAMES[clampWho(who)];
export const petName = (who: number) => PET_NAMES[clampWho(who)];

/** Localized stage name of a pet (`pet.{who}.stage{n}`); who and stage are clamped. */
export function petStageName(who: number, stage: number, t: Translate): string {
  return t(`pet.${clampWho(who)}.stage${clampPetStage(stage)}` as MessageKey);
}
