import { useCallback, useState, type ReactNode } from 'react';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { useEntering } from '@/design/motion';
import { useT } from '@/i18n';

import { RIVE_FILES } from './assets';
import { CoachArt } from './coach-art';
import { clampPetStage, riveValues, RIVE_CONTRACT, type CharacterKind, type CoachMood, type PetMood, type RiveValues } from './contract';
import { petStageName } from './pet';
import { PetArt } from './pet-art';
import { RiveCharacter } from './rive-character';

export { petStageName };
export type { CoachMood, PetMood };

/*
 * Pet and coach (GAME-02): Rive when the character's .riv is registered in `assets.ts`, otherwise the original
 * static art. Reduced motion, `forceStatic` or any Rive error also show the static art (NFR-06). Animation
 * projects game state; it never owns it.
 */

type CharacterProps = {
  kind: CharacterKind;
  label: string;
  values: RiveValues;
  celebrateSignal: number;
  forceStatic: boolean;
  size: number;
  art: ReactNode;
};

function Character({ kind, label, values, celebrateSignal, forceStatic, size, art }: CharacterProps) {
  const reduceMotion = useReducedMotion();
  const [failed, setFailed] = useState(false);
  const onFail = useCallback(() => setFailed(true), []);
  const pop = useEntering('pop');
  // Pop only for increments after mount, not for a signal the screen already had when it rendered.
  const [mountedSignal] = useState(celebrateSignal);
  const file = RIVE_FILES[kind];
  const frame = { width: size, height: size };

  if (file === null || reduceMotion || forceStatic || failed) {
    return (
      <Animated.View
        key={celebrateSignal}
        entering={celebrateSignal !== mountedSignal ? pop : undefined}
        testID={`${kind}-static`}
        accessible
        accessibilityRole="image"
        accessibilityLabel={label}
        style={frame}>
        {art}
      </Animated.View>
    );
  }
  const contract = RIVE_CONTRACT[kind];
  return (
    <RiveCharacter
      file={file}
      artboard={contract.artboard}
      viewModel={contract.viewModel}
      values={values}
      celebrateTrigger="celebrate"
      celebrateSignal={celebrateSignal}
      tapTrigger="tap"
      label={label}
      size={frame}
      testID={`${kind}-rive`}
      onFail={onFail}
    />
  );
}

export function PetCharacter({
  stage,
  mood = 'idle',
  celebrateSignal = 0,
  forceStatic = false,
  size = 160,
}: {
  stage: number;
  mood?: PetMood;
  celebrateSignal?: number;
  forceStatic?: boolean;
  size?: number;
}) {
  const t = useT();
  const shown = clampPetStage(stage);
  return (
    <Character
      kind="pet"
      label={t('characters.petLabel', { stage: shown, name: petStageName(shown, t) })}
      values={riveValues({ kind: 'pet', stage: shown, mood })}
      celebrateSignal={celebrateSignal}
      forceStatic={forceStatic}
      size={size}
      art={<PetArt stage={shown} size={size} />}
    />
  );
}

export function CoachCharacter({
  mood = 'idle',
  talking = false,
  celebrateSignal = 0,
  size = 96,
  forceStatic = false,
}: {
  mood?: CoachMood;
  talking?: boolean;
  celebrateSignal?: number;
  size?: number;
  forceStatic?: boolean;
}) {
  const t = useT();
  return (
    <Character
      kind="coach"
      label={t('characters.coachLabel')}
      values={riveValues({ kind: 'coach', mood, talking })}
      celebrateSignal={celebrateSignal}
      forceStatic={forceStatic}
      size={size}
      art={<CoachArt mood={mood} size={size} />}
    />
  );
}
