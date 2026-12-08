import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert, Platform, StyleSheet, useWindowDimensions } from 'react-native';

import type { SessionDoc } from '@/domain/contracts';
import type { Repositories, RestTimer } from '@/domain/repositories';
import { GRAMS_PER_LB } from '@/domain/units';
import { haptic } from '@/design/haptics';
import { createTranslator } from '@/i18n';

import { deletePost, findPostsForSession } from '@/features/community/api';
import { router } from 'expo-router';

import { ActiveSessionBar } from './active-session-bar';
import { REPS_REQUIRED, routineMinutes } from './common';
import { readHistoryPages, SessionDetailScreen } from './history-screen';
import { LoggerScreen } from './logger-screen';
import { buildRoutine, exerciseMeta } from './routine-editor';
import { COMPACT_SET_ROW_WIDTH, SetHeader, SetRow } from './set-row';
import { SummaryScreen } from './summary-screen';
import { lastDone, WorkoutsHome } from './workouts-home';

const SESSION_ID = '11111111-1111-4111-8111-111111111111';
const T0 = Date.parse('2026-11-25T10:00:00.000Z');

function makeSession(set: Partial<SessionDoc['exercises'][number]['sets'][number]> = {}): SessionDoc {
  return {
    id: SESSION_ID,
    routineId: null,
    name: 'Push day',
    status: 'active',
    startedAt: new Date(T0).toISOString(),
    completedAt: null,
    timezone: 'UTC',
    localDate: null,
    notes: '',
    exercises: [
      {
        id: '22222222-2222-4222-8222-222222222222',
        position: 0,
        exerciseKey: 'catalog:0025',
        exerciseName: 'Bench press',
        notes: '',
        restSeconds: 90,
        sets: [
          {
            id: '33333333-3333-4333-8333-333333333333',
            position: 0,
            targetReps: 8,
            targetLoadGrams: null,
            reps: null,
            loadGrams: null,
            loadMode: 'external',
            completed: false,
            completedAt: null,
            ...set,
          },
        ],
      },
    ],
  };
}

// In-memory fake of the parts of Repositories these screens use.
const mockState: { session: SessionDoc | null; active: SessionDoc | null; timer: RestTimer; unit: 'kg' | 'lb' } = {
  session: null,
  active: null,
  timer: null,
  unit: 'kg',
};
const mockRepos = {
  sessions: {
    get: jest.fn(() => (mockState.session ? { ...mockState.session, serverRevision: null, pendingOps: 0, conflict: false } : null)),
    active: jest.fn(() => mockState.active),
    history: jest.fn(() => []),
    restTimer: jest.fn(() => mockState.timer),
    previousResults: jest.fn(() => null),
    setCompleted: jest.fn(),
    updateSet: jest.fn(),
    finish: jest.fn(),
    startEmpty: jest.fn(),
    startFromRoutine: jest.fn(),
    startRestTimer: jest.fn(),
    clearRestTimer: jest.fn(),
    extendRestTimer: jest.fn(),
    removeSet: jest.fn(),
    delete: jest.fn(),
  },
  programs: { active: jest.fn(() => null), list: jest.fn(() => []) },
  routines: { list: jest.fn(() => []), createFromSession: jest.fn() },
  catalog: { search: jest.fn(() => []), muscles: jest.fn(() => []), equipment: jest.fn(() => []) },
};

jest.mock('@/db/repositories-context', () => ({
  useRepositories: () => mockRepos,
  useLocalQuery: (read: (r: unknown) => unknown) => read(mockRepos),
}));
jest.mock('@/features/account/account-provider', () => ({
  useAccount: () => ({ state: { kind: 'ready', account: { settings: { weightUnit: mockState.unit, timezone: 'UTC' }, profile: { displayName: '' } } } }),
}));
jest.mock('@/features/account/team', () => ({ useTeam: () => ({ coach: 0, pet: 0 }) }));
jest.mock('@/components/characters/rive-character', () => ({ RiveCharacter: () => null }));
jest.mock('@/components/characters/assets', () => ({ ...jest.requireActual('@/components/characters/assets'), RIVE_FILES: { coach: null, pet: null } }));
jest.mock('@/features/community/api', () => ({ deletePost: jest.fn(), findPostsForSession: jest.fn() }));
jest.mock('@/features/progress/summary-rewards', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return {
    // Renders the desktop slots it is given (lead, after, aside), like the real split layout.
    SummaryRewards: ({ lead, after, aside }: { lead?: React.ReactNode; after?: React.ReactNode; aside?: React.ReactNode }) => (
      <View testID="summary-rewards">
        {lead}
        {after}
        {aside}
      </View>
    ),
    SummaryCharacters: () => <View testID="summary-characters" />,
  };
});
let mockLocale = 'en-US';
let mockDesktop = false;
jest.mock('@/hooks/use-desktop', () => ({ useIsDesktop: () => mockDesktop }));
jest.mock('expo-localization', () => ({ useLocales: () => [{ languageTag: mockLocale }] }));
jest.mock('@/design/haptics', () => ({ haptic: jest.fn() }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn() } }));
// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: jest.fn() }));

function setWidth(width: number) {
  jest.mocked(useWindowDimensions).mockReturnValue({ width, height: 800, scale: 1, fontScale: 1 });
}

beforeEach(() => {
  jest.clearAllMocks();
  setWidth(390);
  mockLocale = 'en-US';
  Object.assign(mockState, { session: makeSession(), active: null, timer: null, unit: 'kg' });
});

afterEach(() => jest.useRealTimers());
// First render loads the screen's lazy RN modules, which can be slow on a cold Jest cache.
jest.setTimeout(30_000);

describe('LoggerScreen', () => {
  it('refuses to complete a set without reps and explains why', async () => {
    await render(<LoggerScreen sessionId={SESSION_ID} />);
    await fireEvent.press(screen.getByLabelText('Complete set 1'));
    expect(screen.getByText(REPS_REQUIRED)).toBeTruthy();
    expect(mockRepos.sessions.setCompleted).not.toHaveBeenCalled();
  });

  it('shows the rest countdown from the persisted deadline after a remount', async () => {
    jest.useFakeTimers({ now: T0 });
    mockState.timer = { sessionId: SESSION_ID, endsAt: new Date(T0 + 75_000).toISOString(), durationSeconds: 90 };
    const first = await render(<LoggerScreen sessionId={SESSION_ID} />);
    expect(screen.getByText('Rest · 1:15')).toBeTruthy();
    await first.unmount();

    // App was closed for 30 s: the countdown is recomputed from the wall clock, not resumed.
    jest.setSystemTime(T0 + 30_000);
    await render(<LoggerScreen sessionId={SESSION_ID} />);
    expect(screen.getByText('Rest · 0:45')).toBeTruthy();

    await act(async () => {
      jest.setSystemTime(T0 + 80_000);
      jest.advanceTimersByTime(1000);
    });
    expect(screen.getByText('Rest complete')).toBeTruthy();
  });

  it('displays weight in lb and saves canonical grams', async () => {
    mockState.unit = 'lb';
    mockState.session = makeSession({ loadGrams: Math.round(100 * GRAMS_PER_LB) });
    await render(<LoggerScreen sessionId={SESSION_ID} />);
    const input = screen.getByLabelText('Set 1 Weight (lb)');
    expect(input.props.value).toBe('100');

    await fireEvent.changeText(input, '110');
    await fireEvent(input, 'blur');
    expect(mockRepos.sessions.updateSet).toHaveBeenCalledWith(SESSION_ID, '33333333-3333-4333-8333-333333333333', {
      loadGrams: Math.round(110 * GRAMS_PER_LB),
    });
  });
});

describe('SetRow commits', () => {
  it('keeps the weight being typed when the reps commit re-renders the row', async () => {
    const view = await render(<LoggerScreen sessionId={SESSION_ID} />);
    await fireEvent.changeText(screen.getByLabelText('Set 1 reps'), '8');
    await fireEvent(screen.getByLabelText('Set 1 reps'), 'blur'); // moving to the weight field commits reps
    await fireEvent.changeText(screen.getByLabelText('Set 1 Weight (kg)'), '60');
    // The committed write comes back as new stored values.
    mockState.session = makeSession({ reps: 8 });
    await view.rerender(<LoggerScreen sessionId={SESSION_ID} />);
    expect(screen.getByLabelText('Set 1 Weight (kg)').props.value).toBe('60');
    expect(screen.getByLabelText('Set 1 reps').props.value).toBe('8');
  });

  it('shows a stored value that changed elsewhere (pull, undo)', async () => {
    const view = await render(<LoggerScreen sessionId={SESSION_ID} />);
    mockState.session = makeSession({ reps: 5, loadGrams: 40_000 });
    await view.rerender(<LoggerScreen sessionId={SESSION_ID} />);
    expect(screen.getByLabelText('Set 1 reps').props.value).toBe('5');
    expect(screen.getByLabelText('Set 1 Weight (kg)').props.value).toBe('40');
  });
});

describe('finishing the workout', () => {
  it('fires a success haptic after the finish write, and not when the write fails', async () => {
    mockState.session = makeSession({ reps: 8, completed: true });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await render(<LoggerScreen sessionId={SESSION_ID} />);
    mockRepos.sessions.finish.mockImplementationOnce(() => {
      throw new Error('disk full');
    });
    await fireEvent.press(screen.getByLabelText('Finish workout'));
    expect(haptic).not.toHaveBeenCalledWith('success');
    await fireEvent.press(screen.getByLabelText('Finish workout'));
    expect(mockRepos.sessions.finish).toHaveBeenCalledTimes(2);
    const successes = (haptic as jest.Mock).mock.calls.filter(([kind]) => kind === 'success');
    expect(successes).toHaveLength(1);
    const successOrder = (haptic as jest.Mock).mock.invocationCallOrder[(haptic as jest.Mock).mock.calls.findIndex(([kind]) => kind === 'success')];
    expect(mockRepos.sessions.finish.mock.invocationCallOrder[1]).toBeLessThan(successOrder);
    alert.mockRestore();
  });
});

describe('set completion', () => {
  it('complete_set_calls_toggle_before_haptic', async () => {
    mockState.session = makeSession({ reps: 8 });
    await render(<LoggerScreen sessionId={SESSION_ID} />);
    await fireEvent.press(screen.getByLabelText('Complete set 1'));
    expect(mockRepos.sessions.setCompleted).toHaveBeenCalledTimes(1);
    expect(haptic).toHaveBeenCalledWith('select');
    expect(mockRepos.sessions.setCompleted.mock.invocationCallOrder[0]).toBeLessThan(
      (haptic as jest.Mock).mock.invocationCallOrder[0],
    );
  });

  it('double_tap_complete_one_toggle', async () => {
    const set = makeSession({ reps: 8 }).exercises[0].sets[0];
    const onToggle = jest.fn();
    await render(
      <SetRow
        set={set}
        index={0}
        unit="kg"
        handlers={{ onCommitReps: jest.fn(), onCommitLoad: jest.fn(), onToggle }}
      />,
    );
    const check = screen.getByLabelText('Complete set 1');
    await fireEvent.press(check);
    await fireEvent.press(check);
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onToggle).toHaveBeenCalledWith(true);
  });

  it('allows un-completing after the completion lands', async () => {
    const done = makeSession({ reps: 8, completed: true }).exercises[0].sets[0];
    const open = { ...done, completed: false };
    const onToggle = jest.fn();
    const handlers = { onCommitReps: jest.fn(), onCommitLoad: jest.fn(), onToggle };
    const view = await render(<SetRow set={open} index={0} unit="kg" handlers={handlers} />);
    await fireEvent.press(screen.getByLabelText('Complete set 1'));
    await view.rerender(<SetRow set={done} index={0} unit="kg" handlers={handlers} />);
    await fireEvent.press(screen.getByLabelText('Set 1 completed. Mark not completed'));
    expect(onToggle.mock.calls).toEqual([[true], [false]]);
  });

  it('keeps weight before reps before the check in focus order', async () => {
    mockState.session = makeSession({ reps: 8 });
    await render(<LoggerScreen sessionId={SESSION_ID} />);
    const labels = screen.getAllByLabelText(/^(Set 1 |Complete set 1)/).map((n) => n.props.accessibilityLabel);
    expect(labels.indexOf('Set 1 Weight (kg)')).toBeLessThan(labels.indexOf('Set 1 reps'));
    expect(labels.indexOf('Set 1 reps')).toBeLessThan(labels.indexOf('Complete set 1'));
  });

  it('completes the set on Enter in the reps field on web only', async () => {
    const set = makeSession({ reps: 8 }).exercises[0].sets[0];
    const onToggle = jest.fn();
    const handlers = { onCommitReps: jest.fn(), onCommitLoad: jest.fn(), onToggle };
    const native = await render(<SetRow set={set} index={0} unit="kg" handlers={handlers} />);
    await fireEvent(screen.getByLabelText('Set 1 reps'), 'submitEditing');
    expect(onToggle).not.toHaveBeenCalled();
    await native.unmount();

    jest.replaceProperty(Platform, 'OS', 'web');
    await render(<SetRow set={set} index={0} unit="kg" handlers={handlers} />);
    await fireEvent(screen.getByLabelText('Set 1 reps'), 'submitEditing');
    expect(onToggle).toHaveBeenCalledWith(true);
    jest.restoreAllMocks();
  });

  it('removes a set from the exercise menu only after confirming', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await render(<LoggerScreen sessionId={SESSION_ID} />);
    await fireEvent.press(screen.getByLabelText(/^Options for /));
    await fireEvent.press(screen.getByText('Remove set 1'));
    expect(mockRepos.sessions.removeSet).not.toHaveBeenCalled();
    const buttons = alert.mock.calls[0][2]!;
    buttons.find((b) => b.style === 'cancel')!.onPress?.();
    expect(mockRepos.sessions.removeSet).not.toHaveBeenCalled();
    buttons.find((b) => b.style === 'destructive')!.onPress?.();
    expect(mockRepos.sessions.removeSet).toHaveBeenCalledWith(SESSION_ID, '33333333-3333-4333-8333-333333333333');
    alert.mockRestore();
  });

  it('retries after a failed write and gives no haptic for it', async () => {
    const set = makeSession({ reps: 8 }).exercises[0].sets[0];
    const onToggle = jest.fn().mockReturnValueOnce(false);
    await render(
      <SetRow set={set} index={0} unit="kg" handlers={{ onCommitReps: jest.fn(), onCommitLoad: jest.fn(), onToggle }} />,
    );
    await fireEvent.press(screen.getByLabelText('Complete set 1'));
    expect(haptic).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText('Complete set 1'));
    expect(onToggle).toHaveBeenCalledTimes(2);
    expect(haptic).toHaveBeenCalledTimes(1);
  });

  it('Enter in reps on web commits instead of un-completing a completed set', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    const set = makeSession({ reps: 8, completed: true }).exercises[0].sets[0];
    const onToggle = jest.fn();
    const onCommitReps = jest.fn();
    await render(
      <SetRow set={set} index={0} unit="kg" handlers={{ onCommitReps, onCommitLoad: jest.fn(), onToggle }} />,
    );
    await fireEvent.changeText(screen.getByLabelText('Set 1 reps'), '9');
    await fireEvent(screen.getByLabelText('Set 1 reps'), 'submitEditing');
    expect(onCommitReps).toHaveBeenCalledWith(9);
    expect(onToggle).not.toHaveBeenCalled();
    jest.restoreAllMocks();
  });

  it('caps font scaling on the fixed-width columns', async () => {
    const set = makeSession().exercises[0].sets[0];
    await render(
      <SetRow set={set} index={0} unit="kg" handlers={{ onCommitReps: jest.fn(), onCommitLoad: jest.fn(), onToggle: jest.fn() }} />,
    );
    expect(screen.getByLabelText('Set 1 reps').props.maxFontSizeMultiplier).toBe(1.4);
    expect(screen.getByLabelText('Set 1 Weight (kg)').props.maxFontSizeMultiplier).toBe(1.4);
  });

  it('wraps long exercise names instead of truncating them', async () => {
    mockState.session = makeSession();
    mockState.session.exercises[0].exerciseName = 'Dumbbell Incline Alternating Hammer Curl With Supination';
    await render(<LoggerScreen sessionId={SESSION_ID} />);
    const title = screen.getByText('Dumbbell Incline Alternating Hammer Curl With Supination');
    expect(title.props.numberOfLines).toBeUndefined();
  });
});

describe('SetRow at 200 % zoom (195 px)', () => {
  const handlers = () => ({ onCommitReps: jest.fn(), onCommitLoad: jest.fn(), onToggle: jest.fn() });

  it('keeps the one-line row at 390 px', async () => {
    const set = makeSession().exercises[0].sets[0];
    await render(<SetRow set={set} index={0} unit="kg" previous="60 kg × 8" handlers={handlers()} />);
    expect(screen.getByText('60 kg × 8')).toBeTruthy();
    expect(StyleSheet.flatten(screen.getByLabelText('Set 1 reps').props.style).flexGrow).toBe(1);
  });

  // A narrower column broke the header mid-word ("Anterio" / "r") at 390 px.
  it.each([
    ['en-US', 'Previous', 'Set'],
    ['es-MX', 'Anterior', 'Serie'],
  ])('fits the whole %s previous header on one line from 380 px up', async (locale, word, setWord) => {
    mockLocale = locale;
    setWidth(COMPACT_SET_ROW_WIDTH);
    await render(<SetHeader unit="kg" />);
    const header = screen.getByText(word);
    expect(header.props.numberOfLines).toBe(1);
    const previous = StyleSheet.flatten(header.props.style);
    expect(previous.minWidth).toBeGreaterThanOrEqual(58);
    // Narrowest one-line row: window minus screen padding (2 × 16), card padding and border (2 × 14), row padding (2 × 6).
    const row = COMPACT_SET_ROW_WIDTH - 32 - 28 - 12;
    const index = StyleSheet.flatten(screen.getByText(setWord).props.style).width;
    const col = StyleSheet.flatten(screen.getByText('kg').props.style).minWidth;
    const check = 48;
    expect(index + previous.minWidth + 2 * col + check + 4 * 8).toBeLessThanOrEqual(row);
  });

  it('wraps the controls, moves previous above them and drops the column header', async () => {
    setWidth(195);
    const set = makeSession().exercises[0].sets[0];
    await render(
      <>
        <SetHeader unit="kg" />
        <SetRow set={set} index={0} unit="kg" previous="60 kg × 8" handlers={handlers()} />
      </>,
    );
    // The header's columns no longer line up with wrapped controls; each field has its own visible label.
    expect(screen.queryByText('Set')).toBeNull();
    expect(screen.getByText('Previous: 60 kg × 8')).toBeTruthy();
    // Visible labels, hidden from assistive tech (the inputs carry the full accessible names).
    expect(screen.getByText('kg', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('Reps', { includeHiddenElements: true })).toBeTruthy();
    const controls = screen.getByTestId('set-controls');
    expect(StyleSheet.flatten(controls.props.style).flexWrap).toBe('wrap');
    // No fixed 64 px input columns: the inputs take the wrapped line's width.
    expect(StyleSheet.flatten(screen.getByLabelText('Set 1 reps').props.style).width).toBeUndefined();
    expect(StyleSheet.flatten(screen.getByLabelText('Set 1 Weight (kg)').props.style).width).toBeUndefined();
  });

  it('keeps weight → reps → complete order and a 44×44 target', async () => {
    setWidth(195);
    const set = makeSession({ reps: 8 }).exercises[0].sets[0];
    const h = handlers();
    await render(<SetRow set={set} index={0} unit="kg" handlers={h} />);
    const labels = screen.getAllByLabelText(/^(Set 1 |Complete set 1)/).map((n) => n.props.accessibilityLabel);
    expect(labels).toEqual(['Set 1 Weight (kg)', 'Set 1 reps', 'Complete set 1']);
    for (const name of ['Complete set 1']) {
      const style = StyleSheet.flatten(screen.getByLabelText(name).props.style);
      expect(style.width).toBeGreaterThanOrEqual(44);
      expect(style.height).toBeGreaterThanOrEqual(44);
    }
    await fireEvent.press(screen.getByLabelText('Complete set 1'));
    expect(h.onToggle).toHaveBeenCalledWith(true);
  });
});

describe('LoggerScreen Spanish', () => {
  it('reads Terminar entrenamiento under es', async () => {
    mockLocale = 'es-MX';
    await render(<LoggerScreen sessionId={SESSION_ID} />);
    expect(screen.getByLabelText('Terminar entrenamiento')).toBeTruthy();
    expect(screen.getByText('Terminar')).toBeTruthy();
    expect(screen.getByLabelText('Completar serie 1')).toBeTruthy();
  });
});

describe('LoggerScreen performance', () => {
  it('does not re-query previous results on clock ticks or set writes', async () => {
    jest.useFakeTimers({ now: T0 });
    mockState.timer = { sessionId: SESSION_ID, endsAt: new Date(T0 + 60_000).toISOString(), durationSeconds: 60 };
    const view = await render(<LoggerScreen sessionId={SESSION_ID} />);
    expect(mockRepos.sessions.previousResults).toHaveBeenCalledTimes(1);

    await act(async () => {
      jest.advanceTimersByTime(3000);
    });
    expect(screen.getByText('Rest · 0:57')).toBeTruthy();
    // A committed set edit re-renders the logger with a new session snapshot.
    mockState.session = makeSession({ reps: 8 });
    await view.rerender(<LoggerScreen sessionId={SESSION_ID} />);
    expect(mockRepos.sessions.previousResults).toHaveBeenCalledTimes(1);
  });
});

describe('ActiveSessionBar', () => {
  it('is hidden without an active workout and resumes it from any tab', async () => {
    const empty = await render(<ActiveSessionBar />);
    expect(screen.queryByLabelText(/Resume active workout/)).toBeNull();
    await empty.unmount();

    mockState.active = makeSession();
    await render(<ActiveSessionBar />);
    await fireEvent.press(screen.getByLabelText('Resume active workout Push day'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/training/session/[id]', params: { id: SESSION_ID } });
  });

  it('never truncates the label or the Resume action, so both wrap at 200 % zoom', async () => {
    mockState.active = makeSession();
    await render(<ActiveSessionBar />);
    const label = screen.getByText('Workout in progress · Push day');
    const resume = screen.getByText('Resume');
    expect(label.props.numberOfLines).toBeUndefined();
    expect(resume.props.numberOfLines).toBeUndefined();
    const wraps = (node: typeof label.parent): boolean =>
      node != null && (StyleSheet.flatten(node.props.style)?.flexWrap === 'wrap' || wraps(node.parent));
    expect(wraps(label.parent)).toBe(true);
  });

  // Measured on web in Nunito Bold 14: "Reanudar" 62.5 px, "Entrenamiento" 95.7 px. Bar content width is the
  // window minus the bar's side insets (2 × 16), card padding (2 × 16) and border (2 × 2).
  it('drops Reanudar under the label at 200 % zoom (195 px) and keeps one row at 390 px', async () => {
    mockLocale = 'es-MX';
    mockState.active = makeSession();
    await render(<ActiveSessionBar />);
    const label = StyleSheet.flatten(screen.getByText('Entrenamiento en curso · Push day').props.style);
    const resume = StyleSheet.flatten(screen.getByText('Reanudar').props.style);
    type Node = ReturnType<typeof screen.getByText> | null;
    const wrapping = (node: Node): Node => (node == null || StyleSheet.flatten(node.props.style)?.flexWrap === 'wrap' ? node : wrapping(node.parent));
    const bar = StyleSheet.flatten(wrapping(screen.getByText('Reanudar'))?.props.style);
    const content = (window: number) => window - 32 - 32 - 4;
    // flexWrap only moves Reanudar to its own line if the label claims a positive base width.
    expect(label.flexBasis).toBeGreaterThan(0);
    expect(label.flexGrow).toBe(1);
    expect(resume.flexShrink).toBe(0);
    const oneRow = label.flexBasis + bar.gap + 62.5;
    expect(oneRow).toBeLessThanOrEqual(content(390));
    expect(oneRow).toBeGreaterThan(content(195));
    // On its own line the label is wide enough for its longest word.
    expect(content(195)).toBeGreaterThan(95.7);
  });

  it('is translated under es-MX', async () => {
    mockLocale = 'es-MX';
    mockState.active = makeSession();
    await render(<ActiveSessionBar />);
    expect(screen.getByText('Entrenamiento en curso · Push day')).toBeTruthy();
    expect(screen.getByText('Reanudar')).toBeTruthy();
    expect(screen.getByLabelText('Reanudar el entrenamiento activo Push day')).toBeTruthy();
  });
});

function finishedSession(name = 'Push day'): SessionDoc {
  const doc = makeSession({ reps: 8, loadGrams: 60_000, completed: true, completedAt: new Date(T0 + 30 * 60_000).toISOString() });
  return { ...doc, name, status: 'completed', completedAt: new Date(T0 + 45 * 60_000).toISOString(), localDate: '2026-11-25' };
}

describe('SummaryScreen', () => {
  it('reads characters, greeting, stat tiles, rewards, then Done; other actions sit in the menu', async () => {
    mockState.session = finishedSession();
    await render(<SummaryScreen sessionId={SESSION_ID} />);
    expect(screen.getByTestId('summary-characters')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Great work!' })).toBeTruthy();
    expect(screen.getByText(/^Push day · /)).toBeTruthy();
    expect(screen.getByLabelText('Duration: 45 min')).toBeTruthy();
    expect(screen.getByLabelText('Sets: 1')).toBeTruthy();
    expect(screen.getByTestId('summary-rewards')).toBeTruthy();
    expect(screen.getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual(['More options', 'Done']);
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(router.navigate).toHaveBeenCalledWith('/');
  });

  it('keeps the long volume unit on its own line', async () => {
    mockState.session = finishedSession();
    await render(<SummaryScreen sessionId={SESSION_ID} />);
    expect(screen.getByText('kg·reps')).toBeTruthy();
    expect(screen.getByLabelText(/480 kg·reps$/)).toBeTruthy();
  });

  it('wraps a long Spanish title and saves it as a routine from the menu', async () => {
    mockLocale = 'es-MX';
    const name = 'Entrenamiento de pierna completo con sentadilla frontal y peso muerto rumano';
    mockState.session = finishedSession(name);
    await render(<SummaryScreen sessionId={SESSION_ID} />);
    expect(screen.getByText(new RegExp(`^${name} · `)).props.numberOfLines).toBeUndefined();
    expect(screen.getByText('Duración')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Más opciones' }));
    for (const item of ['Guardar como rutina', 'Editar entrenamiento', 'Ver en tu historial', 'Publicar en la comunidad']) expect(screen.getByText(item)).toBeTruthy();
    await fireEvent.press(screen.getByText('Guardar como rutina'));
    expect(mockRepos.routines.createFromSession).toHaveBeenCalledWith(SESSION_ID, name);
    expect(screen.getByText(`Rutina "${name}" guardada.`)).toBeTruthy();
  });
});

// At 200 % text (195 px) the greeting was one letter wide and the tiles cut their values ("8.").
describe('SummaryScreen at 200 % text', () => {
  type Node = ReturnType<typeof screen.getByText> | null;
  const style = (node: Node) => StyleSheet.flatten(node?.props.style) ?? {};
  const up = (node: Node, test: (s: ReturnType<typeof style>) => boolean): Node => (node == null || test(style(node)) ? node : up(node.parent, test));

  it('wraps the greeting under the characters and each tile onto its own line, one row each at 390 px', async () => {
    mockState.session = finishedSession();
    await render(<SummaryScreen sessionId={SESSION_ID} />);
    const text = up(screen.getByTestId('summary-title'), (s) => (s.flexBasis as number) > 0);
    expect(style(text?.parent ?? null).flexWrap).toBe('wrap');
    expect(style(text).minWidth).toBe(0);

    const tile = style(screen.getByLabelText('Duration: 45 min'));
    const tiles = up(screen.getByLabelText('Duration: 45 min'), (s) => s.flexWrap === 'wrap');
    const gap = style(tiles).gap as number;
    const content = (window: number) => window - 2 * 20;
    const threeInRow = 3 * (tile.flexBasis as number) + 2 * gap;
    expect(threeInRow).toBeLessThanOrEqual(content(390));
    expect((tile.flexBasis as number) * 2 + gap).toBeGreaterThan(content(195));
  });
});

describe('SummaryScreen on desktop', () => {
  afterEach(() => {
    mockDesktop = false;
  });

  it('puts the tiles, exercises and Done inside the two-column rewards block, with no footer copy', async () => {
    mockDesktop = true;
    mockState.session = finishedSession();
    await render(<SummaryScreen sessionId={SESSION_ID} />);
    expect(screen.getAllByTestId('summary-done')).toHaveLength(1);
    expect(screen.getByLabelText('Sets: 1')).toBeTruthy();
    expect(screen.getByText('1 × 60 kg')).toBeTruthy();
  });
});

describe('SessionDetailScreen delete', () => {
  it('keeps the workout when deleting its published post fails (no false "both deleted")', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mockState.session = { ...makeSession({ reps: 5, completed: true }), status: 'completed', completedAt: new Date(T0 + 60_000).toISOString() };
    jest.mocked(findPostsForSession).mockResolvedValue([{ id: 'p1', publishedAt: '2026-11-25', photoPath: null }]);
    jest.mocked(deletePost).mockRejectedValue(new Error('offline'));
    await render(<SessionDetailScreen sessionId={SESSION_ID} />);
    await fireEvent.press(screen.getByText('Delete workout'));

    const deleteBoth = alert.mock.calls.at(-1)![2]!.find((b) => b.text === 'Delete both')!;
    await act(async () => {
      await deleteBoth.onPress!();
    });
    expect(mockRepos.sessions.delete).not.toHaveBeenCalled();
    expect(alert).toHaveBeenLastCalledWith('Post not deleted', expect.any(String));
  });
});

describe('SessionDetailScreen edit', () => {
  it('opens the editor without structuredClone (missing on some Hermes builds)', async () => {
    mockState.session = { ...makeSession({ reps: 5, completed: true }), status: 'completed', completedAt: new Date(T0 + 60_000).toISOString() };
    const clone = globalThis.structuredClone;
    // @ts-expect-error simulate an engine without structuredClone
    delete globalThis.structuredClone;
    try {
      await render(<SessionDetailScreen sessionId={SESSION_ID} />);
      await fireEvent.press(screen.getByText('Edit workout'));
      expect(screen.getByText('Save changes')).toBeTruthy();
    } finally {
      Object.defineProperty(globalThis, 'structuredClone', { value: clone, configurable: true, writable: true });
    }
  });
});

describe('WorkoutsHome coach suggestion (D-39)', () => {
  const saved = process.env.EXPO_PUBLIC_COACH_API_URL;
  afterEach(() => {
    if (saved === undefined) delete process.env.EXPO_PUBLIC_COACH_API_URL;
    else process.env.EXPO_PUBLIC_COACH_API_URL = saved;
  });

  it('hides the "ask the coach" suggestion when the build has no coach service', async () => {
    delete process.env.EXPO_PUBLIC_COACH_API_URL;
    await render(<WorkoutsHome />);
    expect(screen.queryByText('Ask')).toBeNull();
    expect(screen.queryByText(/can build you a routine/)).toBeNull();
  });

  it('offers it, opening the Coach tab, when the coach service is configured', async () => {
    process.env.EXPO_PUBLIC_COACH_API_URL = 'https://coach.example';
    await render(<WorkoutsHome />);
    await fireEvent.press(screen.getByText('Ask'));
    expect(router.navigate).toHaveBeenCalledWith('/coach');
  });
});

describe('WorkoutsHome', () => {
  it('offers resume or discard when a workout is already active', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mockState.active = makeSession();
    await render(<WorkoutsHome />);
    await fireEvent.press(screen.getByText('Start empty workout'));

    expect(mockRepos.sessions.startEmpty).not.toHaveBeenCalled();
    expect(alert).toHaveBeenCalledWith('Workout in progress', expect.any(String), expect.any(Array));
    const buttons = alert.mock.calls[0][2]!.map((b) => b.text);
    expect(buttons).toEqual(expect.arrayContaining(['Resume', 'Discard']));
  });
});

describe('WorkoutsHome routines', () => {
  it("outlines today's program routine and starts it from its play button", async () => {
    const today = new Date().toISOString().slice(0, 10);
    const weekday = ((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;
    const routine = { id: 'r1', name: 'Pierna A', archived: false, exercises: [], serverRevision: 1, pendingOps: 0, conflict: false };
    jest.mocked(mockRepos.routines.list).mockReturnValue([routine] as never);
    jest.mocked(mockRepos.programs.active).mockReturnValue({ id: 'p1', name: 'Fuerza', days: [{ weekday, routineId: 'r1' }], serverRevision: 1, pendingOps: 0, conflict: false } as never);
    await render(<WorkoutsHome />);
    expect(screen.getByText('Program: Fuerza')).toBeTruthy();
    expect(screen.getByText('Today')).toBeTruthy();
    expect(screen.getByText('1 saved')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Start Pierna A' }));
    expect(mockRepos.sessions.startFromRoutine).toHaveBeenCalledWith('r1');
    jest.mocked(mockRepos.routines.list).mockReturnValue([]);
    jest.mocked(mockRepos.programs.active).mockReturnValue(null);
  });

  it('says when a routine was last done in days, then weeks', () => {
    expect(lastDone('2026-12-04', '2026-12-07', 'es')).toBe('hace 3 días');
    expect(lastDone('2026-12-07', '2026-12-07', 'en')).toBe('today');
    expect(lastDone('2026-11-16', '2026-12-07', 'en')).toBe('3 weeks ago');
    // Hermes on Android has no Intl.RelativeTimeFormat (the release APK crashed on this tab).
    const rtf = Intl.RelativeTimeFormat;
    // @ts-expect-error simulate Hermes
    delete Intl.RelativeTimeFormat;
    try {
      expect(lastDone('2026-12-04', '2026-12-07', 'es')).toBe('hace 3 días');
      expect(lastDone('2026-11-16', '2026-12-07', 'en')).toBe('3 weeks ago');
    } finally {
      Object.defineProperty(Intl, 'RelativeTimeFormat', { value: rtf, configurable: true, writable: true });
    }
  });
});

describe('readHistoryPages', () => {
  it('follows the (completedAt, id) cursor across pages', () => {
    const all = Array.from({ length: 45 }, (_, i) => ({ id: String(i), completedAt: new Date(T0 - i * 60_000).toISOString() }));
    const history = jest.fn(({ limit, before }: { limit: number; before?: { completedAt: string; id: string } }) =>
      all.filter((s) => !before || s.completedAt < before.completedAt).slice(0, limit),
    );
    const repos = { sessions: { history } } as unknown as Repositories;
    expect(readHistoryPages(repos, 1)).toMatchObject({ hasMore: true });
    const two = readHistoryPages(repos, 2);
    expect(two.hasMore).toBe(false);
    expect(two.sessions.map((s) => s.id)).toEqual(all.map((s) => s.id));
    expect(history).toHaveBeenLastCalledWith({ limit: 30, before: { completedAt: all[29].completedAt, id: all[29].id } });
  });
});

describe('routineMinutes', () => {
  const ex = (sets: number, restSeconds: number | null) => ({ restSeconds, sets: Array.from({ length: sets }, () => ({})) });

  it('adds about 45 s per set plus its rest, 90 s when unset', () => {
    // 3 × (45 + 120) + 2 × (45 + 90) = 495 + 270 = 765 s ≈ 13 min
    expect(routineMinutes({ exercises: [ex(3, 120), ex(2, null)] } as never)).toBe(13);
    expect(routineMinutes({ exercises: [] })).toBe(1);
  });
});

describe('routine editor', () => {
  const es = createTranslator('es');
  const draft = (reps: string[], rest: string) => ({ rest, sets: reps.map((r, i) => ({ id: String(i), reps: r, load: '' })) });

  it('summarises targets as a reps range and the rest', () => {
    expect(exerciseMeta(draft(['6', '8', '8'], '120'), es)).toBe('6–8 reps · descanso 2:00');
    expect(exerciseMeta(draft(['12', '12'], ''), es)).toBe('12 reps');
    expect(exerciseMeta(draft(['', ''], ''), es)).toBe('Sin objetivos');
  });

  it('returns errors in the account language', () => {
    const base = { id: '22222222-2222-4222-8222-222222222222', archived: false, origin: 'manual' as const };
    const squat = { id: '33333333-3333-4333-8333-333333333333', exerciseKey: 'squat', exerciseName: 'Squat (Barbell)', notes: '', loadMode: 'external' as const };
    expect(buildRoutine(base, '  ', '', [], 'kg', es)).toBe('Escribe un nombre para la rutina.');
    expect(buildRoutine(base, 'Pierna A', '', [{ ...squat, ...draft(['x'], '90') }], 'kg', es)).toBe(
      'Squat (Barbell), serie 1: las reps objetivo deben ser un número entero.',
    );
  });
});
