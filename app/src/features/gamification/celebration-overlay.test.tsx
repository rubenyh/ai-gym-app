import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { motion } from '@/design/tokens';
import { useCountUp } from '@/design/use-count-up';

import { CelebrationOverlay } from './celebration-overlay';
import type { Celebration } from './celebrations';

const mockQueue: { current: Celebration | null; dismiss: jest.Mock; step: number; total: number } = { current: null, dismiss: jest.fn(), step: 1, total: 1 };
let mockLocale = 'en-US';
jest.mock('@/features/account/team', () => ({ useTeam: () => ({ coach: 0, pet: 0 }) }));
jest.mock('./use-celebrations', () => ({ useCelebrationQueue: () => mockQueue }));
jest.mock('expo-localization', () => ({ useLocales: () => [{ languageTag: mockLocale }] }));
jest.mock('@/components/characters/rive-character', () => ({ RiveCharacter: () => null }));
jest.mock('@/components/characters/assets', () => ({ ...jest.requireActual('@/components/characters/assets'), RIVE_FILES: { coach: null, pet: null } }));
jest.mock('@/design/haptics', () => ({ haptic: jest.fn() }));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual('react-native-reanimated'),
  useReducedMotion: jest.fn(() => false),
}));

beforeEach(() => {
  mockQueue.current = null;
  mockQueue.dismiss = jest.fn();
  mockQueue.step = 1;
  mockQueue.total = 1;
  mockLocale = 'en-US';
  jest.mocked(useReducedMotion).mockReturnValue(false);
});

/** Each new item ignores input for `motion.slow` (double-tap lockout); tests that dismiss wait it out. */
const pastLockout = () =>
  act(async () => {
    jest.advanceTimersByTime(motion.slow);
  });

describe('CelebrationOverlay', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('renders nothing when the queue is empty', async () => {
    const view = await render(<CelebrationOverlay />);
    expect(view.toJSON()).toBeNull();
  });

  it('shows a confirmed badge and dismisses once on a double tap of Continue', async () => {
    mockQueue.current = { kind: 'badge', badgeId: 'workouts_10', key: 'badge:workouts_10' };
    await render(<CelebrationOverlay />);
    expect(screen.getByText('10 workouts unlocked')).toBeTruthy();
    expect(screen.getByTestId('coach-static')).toBeTruthy();
    await pastLockout();
    const button = screen.getByRole('button', { name: 'Continue' });
    await fireEvent.press(button);
    await fireEvent.press(button);
    expect(mockQueue.dismiss).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Continue' }).props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('shows kicker, next-stage line and progress dots, and keeps Continue disabled for the lockout', async () => {
    mockQueue.current = { kind: 'level', level: 3, key: 'level:3' };
    mockQueue.step = 1;
    mockQueue.total = 3;
    await render(<CelebrationOverlay />);
    expect(screen.getByText('Level up')).toBeTruthy();
    expect(screen.getByText('Level 3!')).toBeTruthy();
    expect(screen.getByText('Roco becomes Stone at level 5.')).toBeTruthy();
    expect(screen.getByLabelText('Celebration 1 of 3')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Continue' }).props.accessibilityState).toMatchObject({ disabled: true });
    await pastLockout();
    expect(screen.getByRole('button', { name: 'Continue' }).props.accessibilityState).toMatchObject({ disabled: false });
  });

  it('Escape on web / Android back (onRequestClose) dismisses once too', async () => {
    mockQueue.current = { kind: 'week', weekStart: '2026-11-23', key: 'week:2026-11-23' };
    await render(<CelebrationOverlay />);
    await pastLockout();
    const modal = screen.getByTestId('celebration-overlay');
    await act(async () => {
      modal.props.onRequestClose();
      modal.props.onRequestClose();
    });
    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(mockQueue.dismiss).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Weekly goal met')).toBeTruthy();
  });

  it('a tap on the animation skips it without dismissing; the next item gets a fresh Continue', async () => {
    mockQueue.current = { kind: 'level', level: 4, key: 'level:4' };
    const view = await render(<CelebrationOverlay />);
    expect(screen.getByText('Level 4!')).toBeTruthy();
    expect(screen.getByTestId('pet-static')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Celebration animation, tap to skip'));
    expect(screen.queryByTestId('lottie')).toBeNull();
    expect(mockQueue.dismiss).not.toHaveBeenCalled();

    await pastLockout();
    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    mockQueue.current = { kind: 'pet', stage: 2, key: 'pet:2' };
    await view.rerender(<CelebrationOverlay />);
    expect(screen.getByText('Roco is now Stone!')).toBeTruthy();
    expect(screen.getByTestId('lottie')).toBeTruthy();
    await pastLockout();
    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(mockQueue.dismiss).toHaveBeenCalledTimes(2);
  });

  it.each([false, true])('ignores Continue and back for motion.slow after an item appears (reduced motion: %s)', async (reduced) => {
    jest.mocked(useReducedMotion).mockReturnValue(reduced);
    mockQueue.current = { kind: 'level', level: 3, key: 'level:3' };
    await render(<CelebrationOverlay />);
    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    await act(async () => {
      screen.getByTestId('celebration-overlay').props.onRequestClose();
      jest.advanceTimersByTime(motion.slow - 1);
    });
    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(mockQueue.dismiss).not.toHaveBeenCalled();

    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(mockQueue.dismiss).toHaveBeenCalledTimes(1);
  });

  it('under reduced motion keeps the static final frame and the text', async () => {
    jest.mocked(useReducedMotion).mockReturnValue(true);
    mockQueue.current = { kind: 'week', weekStart: '2026-11-23', key: 'week:2026-11-23' };
    await render(<CelebrationOverlay />);
    expect(screen.getByTestId('lottie').props.progress).toBe(1);
    expect(screen.getByText('Weekly goal met')).toBeTruthy();
  });

  it('wraps long Spanish titles instead of clipping them', async () => {
    mockLocale = 'es-MX';
    mockQueue.current = { kind: 'badge', badgeId: 'four_week_streak', key: 'badge:four_week_streak' };
    await render(<CelebrationOverlay />);
    const title = screen.getByText('Logro desbloqueado: Racha de cuatro semanas');
    expect(title.props.numberOfLines).toBeUndefined();
    expect(screen.getByRole('button', { name: 'Continuar' })).toBeTruthy();
  });

  // At 200 % text (195 x 422 window) the title and body slid under Continue; now they scroll above it.
  it('scrolls the halo, title and body above Continue instead of sliding under it', async () => {
    mockQueue.current = { kind: 'level', level: 2, key: 'level:2' };
    await render(<CelebrationOverlay />);
    type Node = ReturnType<typeof screen.getByText> | null;
    const inScroll = (node: Node): boolean => (node == null ? false : String(node.type) === 'RCTScrollView' || inScroll(node.parent));
    expect(inScroll(screen.getByText('Level 2!'))).toBe(true);
    expect(inScroll(screen.getByText('Roco becomes Stone at level 5.'))).toBe(true);
    expect(inScroll(screen.getByRole('button', { name: 'Continue' }))).toBe(false);
  });

  it('an unknown badge id falls back to the id', async () => {
    mockQueue.current = { kind: 'badge', badgeId: 'mystery_badge', key: 'badge:mystery_badge' };
    await render(<CelebrationOverlay />);
    expect(screen.getByText('mystery_badge unlocked')).toBeTruthy();
  });
});

describe('useCountUp', () => {
  it('returns the target on the first render under reduced motion', async () => {
    jest.mocked(useReducedMotion).mockReturnValue(true);
    const { result } = await renderHook(() => useCountUp(100));
    expect(result.current).toBe(100);
  });

  it('counts from 0 up to the target over the duration', async () => {
    jest.useFakeTimers();
    try {
      const { result } = await renderHook(() => useCountUp(100, 400));
      expect(result.current).toBe(0);
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
      expect(result.current).toBe(100);
    } finally {
      jest.useRealTimers();
    }
  });
});
