import { useId } from 'react';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Path, Rect } from 'react-native-svg';

import { ART, sparklePath } from './art-kit';
import type { CoachMood } from './contract';

/*
 * Provisional static coach (original drawing): a bearded trainer in a royal-blue shirt with a white diagonal
 * stripe, navy trousers and white sneakers. Shown until coach.riv exists, under reduced motion and on Rive errors.
 */

export type CoachPose = 'hips' | 'flex' | 'jump';

/** idle/thinking/stern share the hands-on-hips pose (face changes); proud flexes; celebrating jumps. */
export function coachPose(mood: CoachMood): CoachPose {
  if (mood === 'proud') return 'flex';
  if (mood === 'celebrating') return 'jump';
  return 'hips';
}

const ARM = { strokeWidth: 7, strokeLinecap: 'round', fill: 'none' } as const;

/** Upper arm (sleeve), forearm (skin) and hand for the left side; the right side is mirrored. */
const ARMS: Record<CoachPose, { elbow: [number, number]; hand: [number, number] }> = {
  hips: { elbow: [28, 54], hand: [36, 62] },
  flex: { elbow: [24, 46], hand: [24, 31] },
  jump: { elbow: [29, 32], hand: [24, 17] },
};

function Arm({ pose, side }: { pose: CoachPose; side: 1 | -1 }) {
  const x = (v: number) => (side === 1 ? v : 100 - v);
  const { elbow, hand } = ARMS[pose];
  return (
    <G>
      <Path d={`M${x(37)} 45L${x(elbow[0])} ${elbow[1]}`} stroke={ART.blue} {...ARM} />
      <Path d={`M${x(elbow[0])} ${elbow[1]}L${x(hand[0])} ${hand[1]}`} stroke={ART.warm} {...ARM} />
      <Circle cx={x(hand[0])} cy={hand[1]} r={pose === 'hips' ? 3.5 : 4.5} fill={ART.warm} />
    </G>
  );
}

const BROWS: Record<CoachMood, string> = {
  idle: 'M40 18.5L47 18M53 18L60 18.5',
  thinking: 'M40 17Q43.5 14.5 47 16.5M53 18L60 18.5',
  stern: 'M40 16.5L47 19.5M53 19.5L60 16.5',
  proud: 'M40 17.5Q43.5 16 47 17.5M53 17.5Q56.5 16 60 17.5',
  celebrating: 'M40 16Q43.5 14 47 16M53 16Q56.5 14 60 16',
};

const MOUTHS: Record<CoachMood, string> = {
  idle: 'M45 35.5Q50 38.5 55 35.5',
  thinking: 'M47.5 36.5L53 35.5',
  stern: 'M45.5 36.5L54.5 36.5',
  proud: 'M43.5 35Q50 40.5 56.5 35',
  celebrating: 'M44 34.5Q50 43 56 34.5Z',
};

function Face({ mood }: { mood: CoachMood }) {
  const open = mood === 'celebrating';
  return (
    <G>
      <Path d={BROWS[mood]} stroke={ART.ink} strokeWidth={2} strokeLinecap="round" fill="none" />
      {open ? (
        <Path d="M41 24.5Q44 21 47 24.5M53 24.5Q56 21 59 24.5" stroke={ART.ink} strokeWidth={2} strokeLinecap="round" fill="none" />
      ) : (
        <G>
          <Circle cx={44} cy={24} r={2} fill={ART.ink} />
          <Circle cx={56} cy={24} r={2} fill={ART.ink} />
        </G>
      )}
      <Path
        d={MOUTHS[mood]}
        stroke={ART.white}
        strokeWidth={2}
        strokeLinecap="round"
        fill={open ? ART.white : 'none'}
      />
    </G>
  );
}

export function CoachArt({ mood, size }: { mood: CoachMood; size: number }) {
  const pose = coachPose(mood);
  const jump = pose === 'jump';
  // One id per instance: with a shared id, url(#…) resolves to the first coach in the page, which may sit in a
  // hidden screen, and the stripe then renders unclipped. useId's ":" are not valid in a url(#…) reference.
  const torsoClip = `coach-torso-${useId().replace(/[^A-Za-z0-9_-]/g, '')}`;
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Defs>
        <ClipPath id={torsoClip}>
          <Rect x={34} y={40} width={32} height={28} rx={9} />
        </ClipPath>
      </Defs>
      <Ellipse cx={50} cy={96} rx={jump ? 14 : 20} ry={2.5} fill={ART.ink} opacity={0.12} />
      {jump && <Path d={`${sparklePath(13, 22, 6)}${sparklePath(87, 16, 5)}`} fill={ART.warm} />}
      <G transform={`translate(0 ${jump ? -6 : 0})`}>
        {/* Trousers and sneakers */}
        <Rect x={39} y={63} width={10} height={27} rx={4} fill={ART.ink} />
        <Rect x={51} y={63} width={10} height={27} rx={4} fill={ART.ink} />
        <Rect x={35} y={88} width={15} height={7} rx={3.5} fill={ART.white} stroke={ART.blue} strokeWidth={1.5} />
        <Rect x={50} y={88} width={15} height={7} rx={3.5} fill={ART.white} stroke={ART.blue} strokeWidth={1.5} />
        {/* Shirt with the white diagonal stripe */}
        <Rect x={34} y={40} width={32} height={28} rx={9} fill={ART.blue} />
        <Path d="M30 44L42 36L74 64L62 72Z" fill={ART.white} clipPath={`url(#${torsoClip})`} />
        <Arm pose={pose} side={1} />
        <Arm pose={pose} side={-1} />
        {/* Head, hair and beard */}
        <Rect x={45} y={35} width={10} height={7} rx={2} fill={ART.warm} />
        <Circle cx={36} cy={26} r={3} fill={ART.warm} />
        <Circle cx={64} cy={26} r={3} fill={ART.warm} />
        <Circle cx={50} cy={25} r={14} fill={ART.warm} />
        <Path d="M36 22Q37 9 50 9Q63 9 64 22Q58 15 50 15.5Q42 15 36 22Z" fill={ART.ink} />
        <Path d="M37 27Q38 43 50 43Q62 43 63 27Q60 33 56 33Q50 30 44 33Q40 33 37 27Z" fill={ART.ink} />
        <Face mood={mood} />
      </G>
    </Svg>
  );
}
