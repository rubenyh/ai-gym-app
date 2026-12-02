import { fireEvent, render, screen } from '@testing-library/react-native';
import { Modal } from 'react-native';

import type { RewardSummary } from '@/domain/contracts';
import { sessionFixture } from '@/domain/fixtures';
import { localDateIn, weekStart } from '@/features/progress/calc/dates';

import { CelebrationOverlay } from './celebration-overlay';

/** Real queue hook + overlay against an in-memory account database (reward cache, history, seen record). */
function fakeAccount() {
  const listeners = new Set<() => void>();
  const seen = new Set<string>();
  const markSeen = jest.fn((keys: readonly string[]) => {
    keys.forEach((k) => seen.add(k));
    listeners.forEach((l) => l());
  });
  const state = { summary: null as RewardSummary | null, sessions: [] as unknown[], seen, markSeen };
  const repos = {
    sessions: { history: () => state.sessions },
    rewardCache: { get: () => state.summary },
    celebrations: { seenKeys: () => [...seen], markSeen },
    subscribe: (l: () => void) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
  return { state, repos };
}

let mockRepos: ReturnType<typeof fakeAccount>['repos'];
const today = localDateIn(new Date(), 'UTC');
const mockAccount = {
  state: { kind: 'ready', account: { settings: { timezone: 'UTC' }, goals: [{ effectiveWeek: weekStart(today), targetDays: 1, timezone: 'UTC' }] } },
};
jest.mock('@/db/repositories-context', () => ({ useRepositories: () => mockRepos }));
jest.mock('@/features/account/account-provider', () => ({ useAccount: () => mockAccount }));
jest.mock('expo-router', () => ({ useIsFocused: () => true }));
jest.mock('expo-localization', () => ({ useLocales: () => [{ languageTag: 'en-US' }] }));
jest.mock('@/components/characters/rive-character', () => ({ RiveCharacter: () => null }));
jest.mock('@/components/characters/assets', () => ({ RIVE_FILES: { coach: null, pet: null } }));
jest.mock('@/design/haptics', () => ({ haptic: jest.fn() }));

const summary: RewardSummary = {
  ruleVersion: 1,
  totalXp: 300,
  level: 2,
  xpIntoLevel: 100,
  xpForNextLevel: 250,
  qualifyingSessions: 1,
  badges: [{ badgeId: 'first_workout', unlockedAt: '2026-11-20T10:00:00.000Z' }],
  petStages: [],
  awardedSessionIds: [sessionFixture.id],
};
const todaySession = {
  ...structuredClone(sessionFixture),
  completedAt: `${today}T12:00:00.000Z`,
  timezone: 'UTC',
  localDate: today,
  serverRevision: 1,
  pendingOps: 0,
  conflict: false,
};

const TITLES = ['Level 2!', 'First workout unlocked', 'Weekly goal met'];
const KEYS = ['level:2', 'badge:first_workout', `week:${weekStart(today)}`];

describe('CelebrationOverlay with the real queue', () => {
  type ModalLike = { props: { visible?: boolean }; render(): unknown };
  // The jest Modal is a class component: each render records which instance rendered and its `visible` then.
  let renders: { instance: ModalLike; visible: boolean }[];
  let modalRender: jest.SpyInstance;
  beforeEach(() => {
    renders = [];
    const proto = Modal.prototype as unknown as ModalLike;
    const original = proto.render;
    modalRender = jest.spyOn(proto, 'render').mockImplementation(function (this: ModalLike) {
      renders.push({ instance: this, visible: this.props.visible === true });
      return original.call(this);
    });
  });
  afterEach(() => modalRender.mockRestore());

  async function setUp() {
    const a = fakeAccount();
    mockRepos = a.repos;
    a.state.seen.add('baseline:v1');
    a.state.seen.add('level:1');
    a.state.summary = summary;
    a.state.sessions = [todaySession];
    await render(<CelebrationOverlay />);
    return a;
  }

  it('shows a level, a badge and a week in order, with one Continue each, in one Modal that stays open', async () => {
    const a = await setUp();
    for (let i = 0; i < TITLES.length; i++) {
      expect(screen.getByText(TITLES[i])).toBeTruthy();
      // Claim-on-show: the item on screen is seen, nothing after it is.
      expect(KEYS.filter((k) => a.state.seen.has(k))).toEqual(KEYS.slice(0, i + 1));
      await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    }
    expect(screen.queryByTestId('celebration-overlay')).toBeNull();
    expect(a.state.markSeen.mock.calls).toEqual(KEYS.map((k) => [[k]]));

    // One Modal instance for the whole queue; it opens once and closes once, never in between items.
    expect(new Set(renders.map((r) => r.instance)).size).toBe(1);
    const visible = renders.map((r) => r.visible);
    const firstShown = visible.indexOf(true);
    const lastShown = visible.lastIndexOf(true);
    expect(visible.slice(firstShown, lastShown + 1).every(Boolean)).toBe(true);
    expect(visible[visible.length - 1]).toBe(false);
  });

  it('a double tap of Continue on each item still skips none', async () => {
    const a = await setUp();
    for (let i = 0; i < TITLES.length; i++) {
      expect(screen.getByText(TITLES[i])).toBeTruthy();
      expect(KEYS.filter((k) => a.state.seen.has(k))).toEqual(KEYS.slice(0, i + 1));
      const button = screen.getByRole('button', { name: 'Continue' });
      await fireEvent.press(button);
      await fireEvent.press(button);
    }
    expect(screen.queryByTestId('celebration-overlay')).toBeNull();
    expect(a.state.markSeen).toHaveBeenCalledTimes(3);
  });
});
