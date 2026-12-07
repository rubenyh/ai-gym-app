import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import type { RewardSummary, SessionDoc } from '@/domain/contracts';
import { sessionFixture } from '@/domain/fixtures';

import { BodyWeightScreen } from './body-weight-screen';
import { HomeScreen } from './home-screen';
import { ProgressScreen } from './progress-screen';
import { SummaryCharacters, SummaryRewards } from './summary-rewards';
import { ALL_HISTORY, useProgressData } from './use-progress-data';

let mockSummary: RewardSummary | null = null;
let mockSessions: SessionDoc[] = [];
const mockStartEmpty = jest.fn();
const mockSaveWeight = jest.fn();
let mockListeners: (() => void)[] = [];
let mockFocused = true;
let mockProgram: unknown = null;
let mockRoutine: unknown = null;
let mockLocale = 'en-US';
let mockDesktop = false;
jest.mock('@/hooks/use-desktop', () => ({ useIsDesktop: () => mockDesktop }));
const mockHistory = jest.fn((_opts?: { limit?: number }) => mockSessions.map((s) => ({ ...s, serverRevision: null, pendingOps: 1, conflict: false })));
const mockRepos = {
  sessions: { history: mockHistory, active: () => null, startEmpty: mockStartEmpty },
  programs: { active: () => mockProgram },
  routines: { get: () => mockRoutine },
  bodyWeight: { list: () => [], save: mockSaveWeight, delete: jest.fn() },
  rewardCache: { get: () => mockSummary },
  celebrations: { seenKeys: () => [] as string[], markSeen: jest.fn() },
  subscribe: (l: () => void) => {
    mockListeners.push(l);
    return () => (mockListeners = mockListeners.filter((x) => x !== l));
  },
};
// Same contract as the real hook: re-read on every committed write (subscribe) or dep change.
jest.mock('@/features/account/team', () => ({ useTeam: () => ({ coach: 0, pet: 0 }) }));
jest.mock('@/db/repositories-context', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { useEffect, useMemo, useState } = require('react');
  return {
    useRepositories: () => mockRepos,
    useLocalQuery: (read: (r: unknown) => unknown, deps: unknown[]) => {
      const [version, setVersion] = useState(0);
      useEffect(() => mockRepos.subscribe(() => setVersion((v: number) => v + 1)), []);
      // eslint-disable-next-line react-hooks/exhaustive-deps
      return useMemo(() => read(mockRepos), [version, ...deps]);
    },
  };
});
const mockPetSignals: number[] = [];
jest.mock('@/components/characters/characters', () => {
  const actual = jest.requireActual('@/components/characters/characters');
  return { ...actual, PetCharacter: (p: { celebrateSignal?: number }) => (mockPetSignals.push(p.celebrateSignal ?? 0), actual.PetCharacter(p)) };
});
const mockCalls = { consistency: 0, records: 0 };
jest.mock('./calc/consistency', () => {
  const actual = jest.requireActual('./calc/consistency');
  return { ...actual, weeklyConsistency: (...a: unknown[]) => (mockCalls.consistency++, actual.weeklyConsistency(...a)) };
});
jest.mock('./calc/records', () => {
  const actual = jest.requireActual('./calc/records');
  return { ...actual, computeRecords: (...a: unknown[]) => (mockCalls.records++, actual.computeRecords(...a)) };
});
// Stable state object, like AccountProvider (it only changes when the account changes).
const mockAccountValue = {
  state: {
    kind: 'ready',
    userId: 'u',
    stale: false,
    account: {
      profile: { displayName: 'Ana' },
      settings: { weightUnit: 'kg', timezone: 'Europe/Madrid' },
      goals: [{ effectiveWeek: '2026-11-02', targetDays: 3, timezone: 'Europe/Madrid' }],
    },
  },
};
jest.mock('@/features/account/account-provider', () => ({ useAccount: () => mockAccountValue }));
const mockStart = jest.fn();
jest.mock('@/features/workouts/start-session', () => ({ useStartSession: () => mockStart, openLogger: jest.fn() }));
jest.mock('@/components/characters/rive-character', () => ({ RiveCharacter: () => null }));
jest.mock('@/components/characters/assets', () => ({ ...jest.requireActual('@/components/characters/assets'), RIVE_FILES: { coach: null, pet: null } }));
jest.mock('expo-localization', () => ({ useLocales: () => [{ languageTag: mockLocale }] }));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual('react-native-reanimated'),
  useReducedMotion: jest.fn(() => false),
}));
jest.mock('expo-router', () => ({
  Link: ({ children }: { children: React.ReactNode }) => children,
  useIsFocused: () => mockFocused,
  router: { push: jest.fn() },
}));

describe('progress screens', () => {
  beforeEach(() => {
    mockSummary = null;
    mockSessions = [sessionFixture];
    mockListeners = [];
    mockFocused = true;
    mockProgram = null;
    mockRoutine = null;
    mockLocale = 'en-US';
    mockDesktop = false;
    jest.clearAllMocks();
    jest.mocked(useReducedMotion).mockReturnValue(false);
  });

  it('reads all history once, skips re-reads while hidden and catches up on focus', async () => {
    function Probe() {
      useProgressData();
      return null;
    }
    const view = await render(<Probe />);
    expect(mockHistory).toHaveBeenCalledTimes(1);
    // All-time records/volume/PRs must not be computed from the 50-session default page.
    expect(mockHistory).toHaveBeenCalledWith({ limit: ALL_HISTORY });

    // Hidden tab under the logger: three set saves cause no history reads.
    mockFocused = false;
    await view.rerender(<Probe />);
    await act(async () => mockListeners.forEach((l) => (l(), l(), l())));
    expect(mockHistory).toHaveBeenCalledTimes(1);

    mockFocused = true;
    await view.rerender(<Probe />);
    expect(mockHistory).toHaveBeenCalledTimes(2);

    await act(async () => mockListeners.forEach((l) => l()));
    expect(mockHistory).toHaveBeenCalledTimes(3);
  });

  it('N set saves in the logger cause no history reads or progress recomputation in hidden Home/Progress tabs', async () => {
    const SET_SAVES = 20;
    const notifyWrite = () => act(async () => mockListeners.forEach((l) => l()));
    mockFocused = false; // logger pushed above the tab shell
    await render(
      <>
        <HomeScreen />
        <ProgressScreen />
      </>,
    );
    const reads = mockHistory.mock.calls.length;
    const calc = { ...mockCalls };
    expect(reads).toBe(2); // one initial full-history read per mounted screen

    for (let i = 0; i < SET_SAVES; i++) await notifyWrite();
    expect(mockHistory).toHaveBeenCalledTimes(reads);
    expect(mockCalls).toEqual(calc);
  });

  it('the visible summary re-reads once per write (needed to clear pending labels), never per render', async () => {
    const view = await render(<SummaryRewards sessionId={sessionFixture.id} />);
    const reads = mockHistory.mock.calls.length;
    await view.rerender(<SummaryRewards sessionId={sessionFixture.id} />);
    expect(mockHistory).toHaveBeenCalledTimes(reads);
    for (let i = 0; i < 3; i++) await act(async () => mockListeners.forEach((l) => l()));
    expect(mockHistory).toHaveBeenCalledTimes(reads + 3);
  });

  it('fires the summary pet celebrate trigger once after mount, and still renders the static art', async () => {
    mockPetSignals.length = 0;
    await render(<SummaryCharacters />);
    expect(mockPetSignals).toContain(1);
    expect(mockPetSignals.filter((n) => n > 1)).toHaveLength(0);
    expect(screen.getByTestId('pet-static')).toBeTruthy();
    expect(screen.getByTestId('coach-static')).toBeTruthy();
  });

  it('marks new records provisional while the workout is unsynced', async () => {
    const lighter = structuredClone(sessionFixture);
    lighter.id = '99999999-9999-4999-8999-999999999999';
    lighter.completedAt = '2026-11-01T10:00:00.000Z';
    lighter.localDate = '2026-11-01';
    for (const e of lighter.exercises) for (const set of e.sets) if (set.loadGrams) set.loadGrams -= 10_000;
    mockSessions = [sessionFixture, lighter];
    await render(<SummaryRewards sessionId={sessionFixture.id} />);
    const prs = screen.getAllByTestId('summary-pr');
    expect(prs.length).toBeGreaterThan(0);
    expect(prs.map((p) => p.props.accessibilityLabel).join(' ')).toContain('confirming…');
  });

  it('Home shows provisional XP labelled pending and starts an empty workout', async () => {
    await render(<HomeScreen />);
    expect(screen.getByText('Hi, Ana')).toBeTruthy();
    expect(screen.getByTestId('xp-pending').props.children.join('')).toContain('Pending sync');
    await fireEvent.press(screen.getByText('Start empty workout'));
    expect(mockStart).toHaveBeenCalledWith();
  });

  it('Home exposes the level, the coach and a start button in English', async () => {
    await render(<HomeScreen />);
    expect(screen.getByText(/^Level \d+$/)).toBeTruthy();
    expect(screen.getByLabelText('Marco')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Start empty workout' })).toBeTruthy();
    expect(screen.getByTestId('week-goal')).toBeTruthy();
  });

  it('Home renders a long planned routine name in full and offers to start it', async () => {
    const longName = 'Upper body hypertrophy block with extra lateral raises and cable work';
    mockProgram = { name: 'Plan', days: Array.from({ length: 7 }, (_, i) => ({ weekday: i + 1, routineId: 'r1' })) };
    mockRoutine = { id: 'r1', name: longName, archived: false, exercises: [] };
    await render(<HomeScreen />);
    expect(screen.getAllByText(longName).length).toBeGreaterThan(0);
    for (const node of screen.getAllByText(longName)) expect(node.props.numberOfLines).toBeUndefined();
    await fireEvent.press(screen.getByTestId('start-planned'));
    expect(mockStart).toHaveBeenCalledWith('r1');
  });

  it('Home on desktop moves the main action to the header and lists recent activity', async () => {
    mockDesktop = true;
    mockProgram = { name: 'Plan', days: Array.from({ length: 7 }, (_, i) => ({ weekday: i + 1, routineId: 'r1' })) };
    mockRoutine = {
      id: 'r1',
      name: 'Leg day',
      archived: false,
      exercises: [{ id: 'e1', exerciseName: 'Squat (Barbell)', restSeconds: 120, sets: [{ targetReps: 6 }, { targetReps: 8 }, { targetReps: 8 }] }],
    };
    await render(<HomeScreen />);
    expect(screen.getAllByTestId('start-planned')).toHaveLength(1);
    expect(screen.queryByLabelText('Profile & settings')).toBeNull();
    expect(screen.getByText('3 × 6–8')).toBeTruthy();
    expect(screen.getByText('Recent activity')).toBeTruthy();
    expect(screen.getByText(sessionFixture.name)).toBeTruthy();
    expect(screen.getByLabelText(/days? trained this week$/)).toBeTruthy();
  });

  it('Progress on desktop shows 12 weeks of consistency', async () => {
    mockDesktop = true;
    await render(<ProgressScreen />);
    expect(screen.getByText('Consistency · last 12 weeks')).toBeTruthy();
  });

  // At 200 % text (195 px) the pet chip cut "Change" and the coach tip ran off screen.
  it('Home lets the pet chip shrink and wraps the coach tip under Marco at 200 % text', async () => {
    await render(<HomeScreen />);
    const style = (node: { props: { style?: unknown } } | null) => StyleSheet.flatten(node?.props.style as never) ?? {};
    const chip = screen.getByRole('link', { name: /change your team$/ });
    expect(style(chip)).toMatchObject({ flexShrink: 1, maxWidth: '100%' });
    const tip = screen.getByTestId('coach-tip');
    expect(style(tip)).toMatchObject({ flexShrink: 1, minWidth: 0 });
    expect(style(tip.parent).flexWrap).toBe('wrap');
  });

  // At 200 % text the day numbers overlapped; the grid keeps a minimum cell width and scrolls sideways instead.
  it('SummaryRewards keeps calendar days a minimum width inside a horizontal scroll', async () => {
    await render(<SummaryRewards sessionId={sessionFixture.id} />);
    type Node = ReturnType<typeof screen.getByLabelText> | null;
    const grid = screen.getByLabelText(/ calendar\. /);
    const scroll = (node: Node): Node => (node == null || String(node.type) === 'RCTScrollView' ? node : scroll(node.parent));
    expect(scroll(grid)?.props.horizontal).toBe(true);
    const day = grid.children[0] as unknown as { children: { props: { style?: unknown } }[] };
    expect(StyleSheet.flatten(day.children[0].props.style as never)).toMatchObject({ minWidth: 28 });
  });

  it('Home speaks Spanish for es-MX devices', async () => {
    mockLocale = 'es-MX';
    await render(<HomeScreen />);
    expect(screen.getByRole('button', { name: 'Empezar entrenamiento libre' })).toBeTruthy();
    expect(screen.getByText('Hola, Ana')).toBeTruthy();
    expect(screen.getByTestId('xp-pending').props.children.join('')).toContain('Pendiente de sincronizar');
  });

  it('SummaryRewards shows the final +100 XP with the pending label under reduced motion', async () => {
    jest.mocked(useReducedMotion).mockReturnValue(true);
    await render(
      <>
        <SummaryCharacters />
        <SummaryRewards sessionId={sessionFixture.id} />
      </>,
    );
    expect(screen.getByTestId('summary-xp').props.accessibilityLabel).toBe('+100 XP · confirming…');
    expect(screen.getByText('+100 XP')).toBeTruthy();
    expect(screen.getByLabelText(/^Roco, stage/)).toBeTruthy();
    expect(screen.getByLabelText('Marco')).toBeTruthy();
  });

  it('SummaryRewards counts the XP up to its final value, labelled in Spanish', async () => {
    jest.useFakeTimers();
    try {
      mockLocale = 'es-MX';
      await render(<SummaryRewards sessionId={sessionFixture.id} />);
      expect(screen.getByTestId('summary-xp').props.accessibilityLabel).toBe('+100 XP · confirmando…');
      await act(async () => {
        jest.advanceTimersByTime(2000);
      });
      expect(screen.getByText('+100 XP')).toBeTruthy();
      expect(screen.getByText('confirmando…')).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  it('SummaryRewards clears the pending label once the server awarded the session', async () => {
    await render(<SummaryRewards sessionId={sessionFixture.id} />);
    expect(screen.getByTestId('summary-xp').props.accessibilityLabel).toContain('confirming…');
    mockSummary = {
      ruleVersion: 1,
      totalXp: 100,
      level: 1,
      xpIntoLevel: 100,
      xpForNextLevel: 200,
      qualifyingSessions: 1,
      badges: [],
      petStages: [],
      awardedSessionIds: [sessionFixture.id],
    };
    await render(<SummaryRewards sessionId={sessionFixture.id} />);
    expect(screen.getByTestId('summary-xp').props.accessibilityLabel).toBe('+100 XP · confirmed');
  });

  it('Progress renders the pet stage, consistency, best set, records, volume and history links', async () => {
    await render(<ProgressScreen />);
    expect(screen.getByText('Progress')).toBeTruthy();
    expect(screen.getByLabelText(/^Path to the .+ stage$/)).toBeTruthy();
    expect(screen.getByText('Consistency · last 8 weeks')).toBeTruthy();
    expect(screen.getByLabelText(/^Days trained per week: /)).toBeTruthy();
    expect(screen.getByText('Barbell Bench Press · best set')).toBeTruthy();
    expect(screen.getByLabelText('Barbell Bench Press best set per session: 60 kg')).toBeTruthy();
    expect(screen.getByText('Log this exercise at least twice to see a trend.')).toBeTruthy();
    expect(screen.getByText('60 kg × 8')).toBeTruthy();
    expect(screen.getAllByText(/kg·reps/).length).toBeGreaterThan(0);
    expect(screen.getByLabelText('Body weight, No entries · Private')).toBeTruthy();
    expect(screen.getByLabelText('Workout history, 1 workout')).toBeTruthy();
  });

  it('Progress renders in Spanish', async () => {
    mockLocale = 'es-MX';
    await render(<ProgressScreen />);
    expect(screen.getByText('Progreso')).toBeTruthy();
    expect(screen.getByText('Récords personales')).toBeTruthy();
    expect(screen.getByText('Barbell Bench Press · mejor serie')).toBeTruthy();
  });

  it('Body weight rejects out-of-range input and saves grams', async () => {
    await render(<BodyWeightScreen />);
    await fireEvent.changeText(screen.getByLabelText('Today (kg)'), '5');
    await fireEvent.press(screen.getByText('Add entry'));
    expect(mockSaveWeight).not.toHaveBeenCalled();
    expect(screen.getByText(/Enter a body weight between/)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Today (kg)'), '72,5');
    await fireEvent.press(screen.getByText('Add entry'));
    expect(mockSaveWeight).toHaveBeenCalledWith(expect.objectContaining({ weightGrams: 72500 }));
  });
});
