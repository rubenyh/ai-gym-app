import type { RewardSummary, SessionDoc } from '@/domain/contracts';
import type { SyncMeta } from '@/domain/repositories';
import { weeklyConsistency, type WeeklyGoal } from '@/features/progress/calc/consistency';
import { weekStart } from '@/features/progress/calc/dates';
import { isQualifyingSession, sessionLocalDate } from '@/features/progress/calc/history';

/**
 * Confirmed-only celebration queue (design "Summary + celebration", D-03). Levels, pet stages and badges come
 * only from the cached server RewardSummary; the week comes only from acknowledged sessions. Nothing here
 * decides a reward: it only diffs confirmed state against what this device already showed.
 */
export type Celebration = { key: string } & (
  | { kind: 'level'; level: number }
  | { kind: 'pet'; stage: number }
  | { kind: 'badge'; badgeId: string }
  | { kind: 'week'; weekStart: string }
);

/** Present once the first summary was recorded as already celebrated (fresh device or re-sign-in). */
export const BASELINE_KEY = 'baseline:v1';

export type ConfirmedWeek = { weekStart: string; achieved: boolean };

/**
 * Current week's goal status counting only sessions the server has acknowledged (no pending ops). It counts as
 * achieved only once the cached server summary also lists every one of them in `awardedSessionIds`: the push
 * acknowledgement lands before the reward summary refresh, and the week must not celebrate before the level or
 * badge the same workout earned.
 */
export function confirmedWeek(
  sessions: readonly (SessionDoc & Pick<SyncMeta, 'pendingOps'>)[],
  goals: readonly WeeklyGoal[],
  today: string,
  awardedSessionIds: readonly string[],
): ConfirmedWeek | null {
  const acknowledged = sessions.filter((s) => s.pendingOps === 0);
  const current = weeklyConsistency(acknowledged, goals, today)[0];
  if (!current) return null;
  const awarded = new Set(awardedSessionIds);
  const covered = acknowledged.every((s) => {
    const d = isQualifyingSession(s) ? sessionLocalDate(s) : null;
    return !d || weekStart(d) !== current.weekStart || awarded.has(s.id);
  });
  return { weekStart: current.weekStart, achieved: current.achieved && covered };
}

const levelKey = (n: number) => `level:${n}`;
const petKey = (n: number) => `pet:${n}`;
const badgeKey = (id: string) => `badge:${id}`;
const weekKey = (w: string) => `week:${w}`;

/** Highest N among `<prefix>:N` keys (high-water mark, so downward corrections never re-celebrate). */
function maxSeen(seen: ReadonlySet<string>, prefix: 'level' | 'pet'): number {
  let max = -Infinity;
  for (const k of seen) {
    if (!k.startsWith(`${prefix}:`)) continue;
    const n = Number(k.slice(prefix.length + 1));
    if (Number.isInteger(n) && n > max) max = n;
  }
  return max;
}

/**
 * What to celebrate now (ordered level, pet, badge, week) and, before the first baseline, which keys to record
 * as already seen without celebrating anything.
 */
export function pendingCelebrations({
  summary,
  seen,
  week,
}: {
  summary: RewardSummary | null;
  seen: ReadonlySet<string>;
  week: ConfirmedWeek | null;
}): { pending: Celebration[]; markBaseline: string[] } {
  if (!summary) return { pending: [], markBaseline: [] };
  const stages = summary.petStages.map((p) => p.stage);

  if (!seen.has(BASELINE_KEY)) {
    const markBaseline = [BASELINE_KEY, levelKey(summary.level), ...stages.map(petKey), ...summary.badges.map((b) => badgeKey(b.badgeId))];
    if (week?.achieved) markBaseline.push(weekKey(week.weekStart));
    return { pending: [], markBaseline };
  }

  const pending: Celebration[] = [];
  if (summary.level > maxSeen(seen, 'level')) pending.push({ kind: 'level', level: summary.level, key: levelKey(summary.level) });
  if (stages.length) {
    const stage = Math.max(...stages);
    if (stage > maxSeen(seen, 'pet')) pending.push({ kind: 'pet', stage, key: petKey(stage) });
  }
  for (const b of summary.badges) {
    const key = badgeKey(b.badgeId);
    if (!seen.has(key)) pending.push({ kind: 'badge', badgeId: b.badgeId, key });
  }
  if (week?.achieved && !seen.has(weekKey(week.weekStart))) pending.push({ kind: 'week', weekStart: week.weekStart, key: weekKey(week.weekStart) });
  return { pending, markBaseline: [] };
}
