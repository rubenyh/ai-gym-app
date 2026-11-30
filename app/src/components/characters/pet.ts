import type { MessageKey, Translate } from '@/i18n';

import { clampPetStage } from './contract';

/** Localized name of a pet stage (`pet.stage1..N`); the stage is clamped to the configured stages. */
export function petStageName(stage: number, t: Translate): string {
  return t(`pet.stage${clampPetStage(stage)}` as MessageKey);
}
