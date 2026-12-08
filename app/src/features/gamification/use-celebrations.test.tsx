import { act, renderHook } from '@testing-library/react-native';

import type { RewardSummary, SessionDoc } from '@/domain/contracts';
import { sessionFixture } from '@/domain/fixtures';
import { localDateIn, weekStart } from '@/features/progress/calc/dates';

import { useCelebrationQueue } from './use-celebrations';

/** In-memory stand-in for one account database: reward cache, history and the seen record. */
function fakeAccount() {
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((l) => l());
  const state = {
    summary: null as RewardSummary | null,
    sessions: [] as (SessionDoc & { serverRevision: number | null; pendingOps: number; conflict: boolean })[],
    seen: new Set<string>(),
    markSeen: jest.fn((keys: readonly string[]) => {
      keys.forEach((k) => state.seen.add(k));
      notify();
    }),
  };
  const repos = {
    sessions: { history: jest.fn(() => state.sessions) },
    rewardCache: { get: () => state.summary },
    celebrations: { seenKeys: () => [...state.seen], markSeen: state.markSeen },
    subscribe: (l: () => void) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
  return { state, repos, notify };
}

let mockRepos: ReturnType<typeof fakeAccount>['repos'];
let mockFocused = true;
const today = localDateIn(new Date(), 'UTC');
const mockAccount = {
  state: { kind: 'ready', account: { settings: { timezone: 'UTC' }, goals: [{ effectiveWeek: weekStart(today), targetDays: 1, timezone: 'UTC' }] } },
};
jest.mock('@/db/repositories-context', () => ({ useRepositories: () => mockRepos }));
jest.mock('@/features/account/account-provider', () => ({ useAccount: () => mockAccount }));
jest.mock('expo-router', () => ({ useIsFocused: () => mockFocused }));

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
const todaySession = (pendingOps: number) => ({
  ...structuredClone(sessionFixture),
  completedAt: `${today}T12:00:00.000Z`,
  timezone: 'UTC',
  localDate: today,
  serverRevision: pendingOps ? null : 1,
  pendingOps,
  conflict: false,
});

describe('useCelebrationQueue', () => {
  beforeEach(() => {
    mockFocused = true;
  });

  it('first summary on a fresh device or after re-sign-in only records a baseline', async () => {
    const a = fakeAccount();
    mockRepos = a.repos;
    a.state.summary = summary({ level: 6, badges: [badge('first_workout')], awardedSessionIds: [sessionFixture.id] });
    a.state.sessions = [todaySession(0)];
    const { result } = await renderHook(() => useCelebrationQueue());
    expect(result.current.current).toBeNull();
    expect([...a.state.seen].sort()).toEqual(['badge:first_workout', 'baseline:v1', 'level:6', `week:${weekStart(today)}`]);
  });

  it('offline -> confirmation -> shown once, marked seen on show, dismissed once', async () => {
    const a = fakeAccount();
    mockRepos = a.repos;
    a.state.summary = summary({ level: 1 });
    const { result } = await renderHook(() => useCelebrationQueue());
    expect(a.state.seen.has('baseline:v1')).toBe(true);

    // Offline workout: the week goal is met locally but nothing is confirmed yet.
    a.state.sessions = [todaySession(1)];
    await act(async () => a.notify());
    expect(result.current.current).toBeNull();

    // Sync acknowledges the session first; the reward summary refresh has not run yet: the week waits, so it
    // never celebrates before the level and badge earned by the same workout.
    a.state.sessions = [todaySession(0)];
    await act(async () => a.notify());
    expect(result.current.current).toBeNull();
    expect(a.state.markSeen).toHaveBeenCalledTimes(1); // only the baseline

    // The server summary then confirms a level and a badge, and covers the session.
    a.state.summary = summary({ level: 2, badges: [badge('first_workout')], awardedSessionIds: [sessionFixture.id] });
    await act(async () => a.notify());
    expect(result.current.current).toMatchObject({ kind: 'level', level: 2 });
    expect([result.current.step, result.current.total]).toEqual([1, 3]); // level, badge, week
    expect(a.state.seen.has('level:2')).toBe(true); // another screen can no longer show it

    // Double tap on "Continue": the second call for the same item is a no-op.
    const dismiss = result.current.dismiss;
    await act(async () => (dismiss(), dismiss()));
    expect(result.current.current).toMatchObject({ kind: 'badge', badgeId: 'first_workout' });
    expect([result.current.step, result.current.total]).toEqual([2, 3]);
    // A late call from the previous item's handler does not dismiss the next item.
    await act(async () => dismiss());
    expect(result.current.current).toMatchObject({ kind: 'badge', badgeId: 'first_workout' });
    await act(async () => result.current.dismiss());
    expect(result.current.current).toMatchObject({ kind: 'week', weekStart: weekStart(today) });
    expect([result.current.step, result.current.total]).toEqual([3, 3]);
    await act(async () => result.current.dismiss());
    expect(result.current.current).toBeNull();

    // Nothing repeats on a later visit.
    const again = await renderHook(() => useCelebrationQueue());
    expect(again.result.current.current).toBeNull();
  });

  it('a downward correction neither celebrates nor repeats', async () => {
    const a = fakeAccount();
    mockRepos = a.repos;
    a.state.seen = new Set(['baseline:v1', 'level:5', 'badge:workouts_10']);
    a.state.summary = summary({ level: 4 });
    const { result } = await renderHook(() => useCelebrationQueue());
    expect(result.current.current).toBeNull();
    a.state.summary = summary({ level: 5, badges: [badge('workouts_10')] });
    await act(async () => a.notify());
    expect(result.current.current).toBeNull();
    expect(a.state.markSeen).not.toHaveBeenCalled();
  });

  it('an unfocused screen never takes the item; account switch does not carry the shown item over', async () => {
    const a = fakeAccount();
    mockRepos = a.repos;
    a.state.seen = new Set(['baseline:v1', 'level:1']);
    a.state.summary = summary({ level: 2 });
    mockFocused = false;
    const view = await renderHook(() => useCelebrationQueue());
    expect(view.result.current.current).toBeNull();
    expect(a.state.seen.has('level:2')).toBe(false);

    mockFocused = true;
    await view.rerender({});
    expect(view.result.current.current).toMatchObject({ kind: 'level', level: 2 });

    // Another account signs in: its own (fresh) database starts from a baseline.
    const b = fakeAccount();
    b.state.summary = summary({ level: 9 });
    mockRepos = b.repos;
    await view.rerender({});
    expect(view.result.current.current).toBeNull();
    expect(b.state.seen.has('level:9')).toBe(true);
    expect(b.state.seen.has('level:2')).toBe(false);
  });

  it('uses the sessions a screen already loaded instead of reading history again', async () => {
    const a = fakeAccount();
    mockRepos = a.repos;
    a.state.seen = new Set(['baseline:v1', 'level:1']);
    a.state.summary = summary({ awardedSessionIds: [sessionFixture.id] });
    const sessions = [todaySession(0)];
    const { result } = await renderHook(() => useCelebrationQueue({ sessions }));
    expect(result.current.current).toMatchObject({ kind: 'week', weekStart: weekStart(today) });
    expect(a.repos.sessions.history).not.toHaveBeenCalled();
  });
});
