import { rules, xpToReachLevel } from '@/features/gamification/rules';

import { bestSetSeries, petStageProgress, recentWeeks } from './charts';
import type { WeekConsistency } from './consistency';
import type { TrendPoint } from './trends';

const point = (id: string, date: string, topLoadGrams: number | null, topReps: number): TrendPoint => ({
  sessionId: id,
  completedAt: `${date}T10:00:00Z`,
  localDate: date,
  topLoadGrams,
  topReps,
  totalReps: topReps,
  volumeGramReps: 0,
  sets: [],
});

describe('petStageProgress', () => {
  const [, second, third] = rules.petStageLevels;

  it('measures XP from the current stage level to the next one', () => {
    const from = xpToReachLevel(second);
    const to = xpToReachLevel(third);
    expect(petStageProgress(from, 2)).toEqual({ next: { stage: 3, level: third }, fraction: 0 });
    expect(petStageProgress((from + to) / 2, 2).fraction).toBeCloseTo(0.5);
  });

  it('is full at the final stage and clamps an unlocked stage ahead of the level', () => {
    expect(petStageProgress(0, rules.petStageLevels.length)).toEqual({ next: null, fraction: 1 });
    // A stage unlocked permanently by the server stays even if XP is below its level: never negative.
    expect(petStageProgress(0, 3).fraction).toBe(0);
  });
});

describe('recentWeeks', () => {
  it('keeps the newest 8 weeks, oldest first', () => {
    const weeks: WeekConsistency[] = Array.from({ length: 10 }, (_, i) => ({ weekStart: `w${i}`, targetDays: 3, timezone: 'UTC', days: i, achieved: i >= 3 }));
    expect(recentWeeks(weeks).map((w) => w.weekStart)).toEqual(['w7', 'w6', 'w5', 'w4', 'w3', 'w2', 'w1', 'w0']);
  });
});

describe('bestSetSeries', () => {
  it('plots the heaviest load per session with its gain over the window in weeks', () => {
    const s = bestSetSeries([point('a', '2026-10-05', 70000, 8), point('b', '2026-10-19', 75000, 6), point('c', '2026-11-30', 82500, 8)]);
    expect(s.by).toBe('load');
    expect(s.points.map((p) => p.value)).toEqual([70000, 75000, 82500]);
    expect(s.delta).toBe(12500);
    expect(s.weeks).toBe(8);
  });

  it('uses reps when the exercise was never loaded and keeps only the last 8 sessions', () => {
    const points = Array.from({ length: 10 }, (_, i) => point(`p${i}`, `2026-11-${String(i + 1).padStart(2, '0')}`, null, 10 + i));
    const s = bestSetSeries(points);
    expect(s.by).toBe('reps');
    expect(s.points).toHaveLength(8);
    expect(s.points[0].value).toBe(12);
    expect(s.delta).toBe(7);
    expect(s.weeks).toBe(1);
  });

  it('a single session has no gain and no span', () => {
    expect(bestSetSeries([point('a', '2026-11-30', 60000, 5)])).toMatchObject({ delta: 0, weeks: 0 });
  });
});
