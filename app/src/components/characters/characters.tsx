import { Image } from 'expo-image';
import { useCallback, useState } from 'react';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { useEntering } from '@/design/motion';
import { useT } from '@/i18n';

import { COACH_ART, PET_ART, RIVE_FILES } from './assets';
import {
  clampPetStage,
  clampWho,
  COACH_MOOD,
  PET_MOOD,
  riveValues,
  RIVE_CONTRACT,
  type CharacterKind,
  type CoachMood,
  type PetMood,
  type RiveValues,
} from './contract';
import { coachName, petName, petStageName } from './pet';
import { RiveCharacter } from './rive-character';

export { coachName, petName, petStageName };
export type { CoachMood, PetMood };

/*
 * Pet and coach (GAME-02): Rive when the character's .riv is registered in `assets.ts`, otherwise the static SVG
 * art. Reduced motion, `forceStatic` or any Rive error also show the static art (NFR-06). Animation
 * projects game state; it never owns it.
 */

type CharacterProps = {
  kind: CharacterKind;
  label: string;
  values: RiveValues;
  celebrateSignal: number;
  forceStatic: boolean;
  size: number;
  art: number;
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
        <Image source={art} style={frame} contentFit="contain" accessible={false} />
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

/** `who`: 0 Roco, 1 Toby, 2 Brote. Stage 1–4 comes from the level; mood: idle, happy (trained today), celebrating. */
export function PetCharacter({
  who = 0,
  stage,
  mood = 'idle',
  celebrateSignal = 0,
  forceStatic = false,
  size = 160,
}: {
  who?: number;
  stage: number;
  mood?: PetMood;
  celebrateSignal?: number;
  forceStatic?: boolean;
  size?: number;
}) {
  const t = useT();
  const pet = clampWho(who);
  const shown = clampPetStage(stage);
  return (
    <Character
      kind="pet"
      label={t('characters.petLabel', { name: petName(pet), stage: shown, stageName: petStageName(pet, shown, t) })}
      values={riveValues({ kind: 'pet', who: pet, stage: shown, mood })}
      celebrateSignal={celebrateSignal}
      forceStatic={forceStatic}
      size={size}
      art={PET_ART[pet][shown - 1][PET_MOOD[mood]]}
    />
  );
}

/** `who`: 0 Marco, 1 Vale, 2 Don Toño. `mood` is the pose: idle, thinking, stern, proud, celebrating (0–4). */
export function CoachCharacter({
  who = 0,
  mood = 'idle',
  celebrateSignal = 0,
  size = 96,
  forceStatic = false,
}: {
  who?: number;
  mood?: CoachMood;
  celebrateSignal?: number;
  size?: number;
  forceStatic?: boolean;
}) {
  const coach = clampWho(who);
  return (
    <Character
      kind="coach"
      label={coachName(coach)}
      values={riveValues({ kind: 'coach', who: coach, mood })}
      celebrateSignal={celebrateSignal}
      forceStatic={forceStatic}
      size={size}
      art={COACH_ART[coach][COACH_MOOD[mood]]}
    />
  );
}
