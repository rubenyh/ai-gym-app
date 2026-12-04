import type { RewardSummary, SessionDoc } from '@/domain/contracts';
import { sessionFixture } from '@/domain/fixtures';

import { BASELINE_KEY, confirmedWeek, pendingCelebrations } from './celebrations';

const summary = (over: Partial<RewardSummary> = {}): RewardSummary => ({
  ruleVersion: 1,
  totalXp: 0,
  level: 1,
  xpIntoLevel: 0,
  xpForNextLevel: 200,
  qualifyingSessions: 0,
  badges: [],
  petStages: [],
  awardedSessionIds: [],
  ...over,
});
const badge = (badgeId: string) => ({ badgeId, unlockedAt: '2026-11-20T10:00:00.000Z' });
const stage = (n: number) => ({ stage: n, unlockedAt: '2026-11-20T10:00:00.000Z' });
const seen = (...keys: string[]) => new Set([BASELINE_KEY, ...keys]);

/** A qualifying completed session on `localDate` with the given unsynced op count. */
const session = (n: number, localDate: string, pendingOps: number): SessionDoc & { pendingOps: number } => ({
  ...structuredClone(sessionFixture),
  id: `00000000-0000-4000-8000-00000000000${n}`,
  completedAt: `${localDate}T18:00:00.000Z`,
  timezone: 'UTC',
  localDate,
  pendingOps,
});

describe('pendingCelebrations (server-confirmed only, D-03)', () => {
  it('nothing without a server summary', () => {
    expect(pendingCelebrations({ summary: null, seen: new Set(), week: { weekStart: '2026-11-23', achieved: true } })).toEqual({
      pending: [],
      markBaseline: [],
    });
  });

  it('baseline_first_summary_celebrates_nothing', () => {
    const r = pendingCelebrations({
      summary: summary({ level: 6, badges: [badge('first_workout'), badge('workouts_10')], petStages: [stage(1), stage(2)] }),
      seen: new Set(),
      week: { weekStart: '2026-11-23', achieved: true },
    });
    expect(r.pending).toEqual([]);
    expect(r.markBaseline).toEqual(
      expect.arrayContaining(['baseline:v1', 'level:6', 'badge:first_workout', 'badge:workouts_10', 'pet:1', 'pet:2', 'week:2026-11-23']),
    );
    expect(r.markBaseline).toHaveLength(7);
  });

  it('baseline skips a week that is not achieved', () => {
    const r = pendingCelebrations({ summary: summary(), seen: new Set(), week: { weekStart: '2026-11-23', achieved: false } });
    expect(r.markBaseline).toEqual(expect.arrayContaining(['baseline:v1', 'level:1']));
    expect(r.markBaseline).not.toContain('week:2026-11-23');
  });

  it('new_badge_after_baseline', () => {
    const r = pendingCelebrations({
      summary: summary({ badges: [badge('first_workout'), badge('workouts_10')] }),
      seen: seen('level:1', 'badge:first_workout'),
      week: null,
    });
    expect(r).toEqual({ pending: [{ kind: 'badge', badgeId: 'workouts_10', key: 'badge:workouts_10' }], markBaseline: [] });
  });

  it('level_up_once', () => {
    const s = summary({ level: 5 });
    expect(pendingCelebrations({ summary: s, seen: seen('level:4'), week: null }).pending).toEqual([{ kind: 'level', level: 5, key: 'level:5' }]);
    expect(pendingCelebrations({ summary: s, seen: seen('level:4', 'level:5'), week: null }).pending).toEqual([]);
  });

  it('downward_correction_no_celebration', () => {
    expect(pendingCelebrations({ summary: summary({ level: 4 }), seen: seen('level:5'), week: null }).pending).toEqual([]);
    // Back up to 5 after the correction: already celebrated, never repeats.
    expect(pendingCelebrations({ summary: summary({ level: 5 }), seen: seen('level:5'), week: null }).pending).toEqual([]);
    // Pet stages follow the same high-water rule.
    expect(pendingCelebrations({ summary: summary({ petStages: [stage(1)] }), seen: seen('level:1', 'pet:2'), week: null }).pending).toEqual([]);
  });

  it('badge_revoked_and_restored_no_repeat', () => {
    const before = seen('level:1', 'badge:workouts_10');
    // Revoked: the summary no longer lists it, nothing to celebrate.
    expect(pendingCelebrations({ summary: summary(), seen: before, week: null }).pending).toEqual([]);
    // Restored: listed again, already seen.
    expect(pendingCelebrations({ summary: summary({ badges: [badge('workouts_10')] }), seen: before, week: null }).pending).toEqual([]);
  });

  it('order', () => {
    const r = pendingCelebrations({
      summary: summary({ level: 5, petStages: [stage(1), stage(2)], badges: [badge('workouts_10')] }),
      seen: seen('level:4', 'pet:1'),
      week: { weekStart: '2026-11-23', achieved: true },
    });
    expect(r.pending).toEqual([
      { kind: 'level', level: 5, key: 'level:5' },
      { kind: 'pet', stage: 2, key: 'pet:2' },
      { kind: 'badge', badgeId: 'workouts_10', key: 'badge:workouts_10' },
      { kind: 'week', weekStart: '2026-11-23', key: 'week:2026-11-23' },
    ]);
    expect(r.markBaseline).toEqual([]);
  });

  it('a seen week does not repeat', () => {
    const week = { weekStart: '2026-11-23', achieved: true };
    expect(pendingCelebrations({ summary: summary(), seen: seen('level:1', 'week:2026-11-23'), week }).pending).toEqual([]);
  });
});

describe('confirmedWeek', () => {
  const goals = [{ effectiveWeek: '2026-11-02', targetDays: 3, timezone: 'UTC' }];
  const today = '2026-11-26'; // Thursday; week starts Monday 2026-11-23

  it('week_only_from_synced_sessions', () => {
    const days = ['2026-11-23', '2026-11-24', '2026-11-25'];
    const oneUnsynced = days.map((d, i) => session(i, d, i === 2 ? 1 : 0));
    const awarded = oneUnsynced.map((s) => s.id);
    expect(confirmedWeek(oneUnsynced, goals, today, awarded)).toEqual({ weekStart: '2026-11-23', achieved: false });
    const allSynced = days.map((d, i) => session(i, d, 0));
    expect(confirmedWeek(allSynced, goals, today, awarded)).toEqual({ weekStart: '2026-11-23', achieved: true });
  });

  it('week waits until the server summary covers every counted session (level/badge celebrate first)', () => {
    const days = ['2026-11-23', '2026-11-24', '2026-11-25'];
    const synced = days.map((d, i) => session(i, d, 0));
    // Push acknowledged all three, but the reward summary refresh has not listed the latest one yet.
    const stale = synced.slice(0, 2).map((s) => s.id);
    expect(confirmedWeek(synced, goals, today, stale)).toEqual({ weekStart: '2026-11-23', achieved: false });
    expect(confirmedWeek(synced, goals, today, [])).toEqual({ weekStart: '2026-11-23', achieved: false });
    // An awarded session from an earlier week does not stand in for this week's.
    const older = session(7, '2026-11-16', 0);
    expect(confirmedWeek([...synced, older], goals, today, [...stale, older.id])).toEqual({ weekStart: '2026-11-23', achieved: false });
    expect(confirmedWeek([...synced, older], goals, today, synced.map((s) => s.id))).toEqual({ weekStart: '2026-11-23', achieved: true });
  });

  it('null without a goal in force this week', () => {
    expect(confirmedWeek([session(1, '2026-11-23', 0)], [], today, [])).toBeNull();
    expect(confirmedWeek([session(1, '2026-11-23', 0)], [{ effectiveWeek: '2026-11-30', targetDays: 1, timezone: 'UTC' }], today, [])).toBeNull();
  });
});
