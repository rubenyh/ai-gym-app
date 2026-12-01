import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import { rules } from '@/features/gamification/rules';

import { ART, sparklePath } from './art-kit';
import { clampPetStage } from './contract';

/*
 * Provisional static pet (original drawing): a kettlebell creature that grows with each stage of
 * `rules.petStageLevels`. Shown until pet.riv exists, under reduced motion and on Rive errors.
 */

export type PetBuild = { scale: number; arms: boolean; flex: boolean; belt: boolean };

/** How big and strong the pet looks at a stage; derived from the stage count, never a fixed number of stages. */
export function petBuild(stage: number): PetBuild {
  const last = rules.petStageLevels.length;
  const growth = last > 1 ? (clampPetStage(stage) - 1) / (last - 1) : 1;
  return { scale: 0.55 + 0.45 * growth, arms: growth > 0, flex: growth >= 0.5, belt: growth === 1 };
}

const LIMB = { stroke: ART.blue, strokeWidth: 8, strokeLinecap: 'round', fill: 'none' } as const;

function Arms({ flex, side }: { flex: boolean; side: 1 | -1 }) {
  const x = (v: number) => (side === 1 ? v : 100 - v);
  if (!flex) return <Path d={`M${x(22)} 68L${x(12)} 78`} {...LIMB} />;
  return (
    <G>
      <Path d={`M${x(21)} 64L${x(9)} 58L${x(12)} 44`} {...LIMB} />
      <Circle cx={x(12)} cy={54} r={6} fill={ART.blue} />
      <Circle cx={x(12)} cy={42} r={5} fill={ART.warm} />
    </G>
  );
}

export function PetArt({ stage, size }: { stage: number; size: number }) {
  const build = petBuild(stage);
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Ellipse cx={50} cy={96} rx={24 * build.scale} ry={2.5} fill={ART.ink} opacity={0.12} />
      {build.belt && <Path d={`${sparklePath(12, 20, 6)}${sparklePath(88, 26, 5)}`} fill={ART.warm} />}
      <G transform={`translate(50 94) scale(${build.scale}) translate(-50 -94)`}>
        {/* Handle, then the bell body with a flat base */}
        <Path d="M31 46C31 12 69 12 69 46" stroke={ART.blueDeep} strokeWidth={9} strokeLinecap="round" fill="none" />
        {build.arms && <Arms flex={build.flex} side={1} />}
        {build.arms && <Arms flex={build.flex} side={-1} />}
        <Circle cx={50} cy={62} r={32} fill={ART.blue} />
        <Rect x={35} y={87} width={30} height={7} rx={3.5} fill={ART.blueDeep} />
        <Ellipse cx={37} cy={49} rx={5} ry={9} fill={ART.white} opacity={0.25} />
        {build.flex && <Rect x={27} y={39} width={46} height={6} rx={3} fill={ART.warm} />}
        {build.belt && (
          <G>
            <Rect x={25} y={79} width={50} height={7} rx={3} fill={ART.warm} />
            <Rect x={44} y={77} width={12} height={11} rx={2.5} fill={ART.warmDeep} />
          </G>
        )}
        {/* Face */}
        <Circle cx={40} cy={60} r={6} fill={ART.white} />
        <Circle cx={60} cy={60} r={6} fill={ART.white} />
        <Circle cx={41} cy={61} r={3} fill={ART.ink} />
        <Circle cx={61} cy={61} r={3} fill={ART.ink} />
        <Circle cx={32} cy={70} r={3.5} fill={ART.warm} opacity={0.8} />
        <Circle cx={68} cy={70} r={3.5} fill={ART.warm} opacity={0.8} />
        <Path d="M43 70Q50 77 57 70" stroke={ART.white} strokeWidth={3} strokeLinecap="round" fill="none" />
      </G>
    </Svg>
  );
}
