import { rules, xpToReachLevel } from '@/features/gamification/rules';

import type { WeekConsistency } from './consistency';
import type { TrendPoint } from './trends';

/**
 * Progress toward the next pet stage, measured in XP between the level that unlocked the current stage and the level
 * of the next one. `next` is null at the final stage (fraction 1).
 */
export function petStageProgress(totalXp: number, petStage: number): { next: { stage: number; level: number } | null; fraction: number } {
  const levels = rules.petStageLevels;
  const nextLevel = levels[petStage];
  if (nextLevel === undefined) return { next: null, fraction: 1 };
  const from = xpToReachLevel(levels[petStage - 1] ?? 1);
  const to = xpToReachLevel(nextLevel);
  const fraction = to > from ? Math.min(1, Math.max(0, (totalXp - from) / (to - from))) : 0;
  return { next: { stage: petStage + 1, level: nextLevel }, fraction };
}

/** The last `count` weeks, oldest first (input is newest first, as `weeklyConsistency` returns it). */
export function recentWeeks(weeks: readonly WeekConsistency[], count = 8): WeekConsistency[] {
  return weeks.slice(0, count).reverse();
}

export type BestSetSeries = {
  /** 'load' plots the heaviest external load (grams); 'reps' plots the most reps when nothing was loaded. */
  by: 'load' | 'reps';
  points: { sessionId: string; value: number; localDate: string | null }[];
  /** Last value minus first value of the window. */
  delta: number;
  /** Whole weeks between the first and last point of the window (at least 1 when there are two points). */
  weeks: number;
};

/** Best set per session for the last `count` sessions of an exercise, oldest first. */
export function bestSetSeries(points: readonly TrendPoint[], count = 8): BestSetSeries {
  const by = points.some((p) => p.topLoadGrams !== null) ? 'load' : 'reps';
  const window = points.filter((p) => by === 'reps' || p.topLoadGrams !== null).slice(-count);
  const series = window.map((p) => ({ sessionId: p.sessionId, value: by === 'load' ? p.topLoadGrams! : p.topReps, localDate: p.localDate }));
  const first = series[0];
  const last = series[series.length - 1];
  const day = (p: TrendPoint) => Date.parse(`${p.localDate ?? p.completedAt.slice(0, 10)}T00:00:00Z`);
  const weeks = series.length > 1 ? Math.max(1, Math.round((day(window[window.length - 1]) - day(window[0])) / (7 * 86_400_000))) : 0;
  return { by, points: series, delta: first && last ? last.value - first.value : 0, weeks };
}
