import { Platform, StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { Button } from '@/components/form';
import { haptic } from '@/design/haptics';

import { Chip, PressableButton, ProgressRing, XpBar } from './index';

jest.mock('@/design/haptics', () => ({ haptic: jest.fn() }));
// Records the props ProgressRing passes to <Circle> before react-native-svg turns them into a native matrix.
const mockCircleProps: Record<string, unknown>[] = [];
jest.mock('react-native-svg', () => {
  const actual = jest.requireActual<typeof import('react-native-svg')>('react-native-svg');
  const React = jest.requireActual<typeof import('react')>('react');
  const Circle = React.forwardRef<unknown, Record<string, unknown>>(function RecordingCircle(props, ref) {
    mockCircleProps.push(props);
    return React.createElement(actual.Circle, { ...props, ref } as never);
  });
  return { ...actual, __esModule: true, default: actual.default, Circle };
});

describe('PressableButton', () => {
  it('calls onPress once and fires a light haptic for primary', async () => {
    const onPress = jest.fn();
    await render(<PressableButton label="Save" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(haptic).toHaveBeenCalledWith('light');
  });

  it('ignores presses and reports busy while busy', async () => {
    const onPress = jest.fn();
    await render(<PressableButton label="Save" onPress={onPress} busy />);
    const button = screen.getByRole('button', { name: 'Save' });
    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
    expect(button.props.accessibilityState).toMatchObject({ busy: true });
  });

  it('ignores presses while disabled', async () => {
    const onPress = jest.fn();
    await render(<PressableButton label="Save" onPress={onPress} disabled />);
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe('XpBar', () => {
  it('exposes progressbar value', async () => {
    await render(<XpBar value={150} max={300} label="Level 2" />);
    const bar = screen.getByRole('progressbar');
    expect(bar.props.accessibilityValue).toEqual({ min: 0, max: 300, now: 150 });
    expect(bar.props.accessibilityLabel).toBe('Level 2');
  });

  it('shows the XP text once next to the title and reads both', async () => {
    await render(<XpBar value={340} max={500} label="340 / 500 XP" title="Level 6" />);
    expect(screen.getAllByText('340 / 500 XP')).toHaveLength(1);
    expect(screen.getByRole('progressbar').props.accessibilityLabel).toBe('Level 6, 340 / 500 XP');
  });

  it('clamps now to [0, max]', async () => {
    await render(<XpBar value={-5} max={300} label="Level 2" />);
    expect(screen.getByRole('progressbar').props.accessibilityValue.now).toBe(0);
  });
});

describe('ProgressRing', () => {
  it('clamps now to max', async () => {
    await render(<ProgressRing value={5} max={3} label="Weekly" />);
    expect(screen.getByRole('progressbar').props.accessibilityValue).toEqual({ min: 0, max: 3, now: 3 });
  });

  it('starts the arc at the top with an SVG transform, not rotation/origin (invalid DOM props on web)', async () => {
    mockCircleProps.length = 0;
    const { container } = await render(<ProgressRing value={1} max={2} label="Weekly" size={88} />);
    const arc = mockCircleProps.filter((p) => p.strokeLinecap === 'round').at(-1)!;
    expect(arc.rotation).toBeUndefined();
    expect(arc.origin).toBeUndefined();
    expect(arc.transform).toBe('rotate(-90 44 44)');
    // Native output is the same −90° turn about the centre: matrix [cos, sin, −sin, cos, e, f].
    const host = container.queryAll((n) => n.type === 'RNSVGCircle' && n.props.strokeLinecap !== undefined);
    const matrix = host.at(-1)!.props.matrix as number[];
    [0, -1, 1, 0, 0, 88].forEach((v, i) => expect(matrix[i]).toBeCloseTo(v));
  });
});

describe('Chip', () => {
  it('exposes selected state and presses', async () => {
    const onPress = jest.fn();
    await render(<Chip label="Push" selected onPress={onPress} />);
    const chip = screen.getByRole('button', { name: 'Push' });
    expect(chip.props.accessibilityState).toMatchObject({ selected: true });
    await fireEvent.press(chip);
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('legacy Button', () => {
  it('still renders its label with the button role', async () => {
    await render(<Button label="Go" onPress={() => {}} />);
    expect(screen.getByRole('button', { name: 'Go' })).toBeTruthy();
    expect(screen.getByText('Go')).toBeTruthy();
  });
});

describe('web focus-visible outline', () => {
  const original = Platform.OS;
  afterEach(() => {
    Platform.OS = original;
  });
  const outlineOf = (el: { props: { style?: unknown } }) => {
    const style = typeof el.props.style === 'function' ? el.props.style({ pressed: false }) : el.props.style;
    return StyleSheet.flatten(style as never)?.outlineWidth;
  };

  it.each([
    ['PressableButton', <PressableButton key="b" label="Go" onPress={() => {}} />],
    ['Chip', <Chip key="c" label="Go" selected={false} onPress={() => {}} />],
  ])('%s outlines only when the target matches :focus-visible', async (_name, element) => {
    Platform.OS = 'web';
    await render(element);
    const button = screen.getByRole('button', { name: 'Go' });
    expect(outlineOf(button)).toBeUndefined();
    await fireEvent(button, 'focus', { nativeEvent: { target: { matches: () => false } } });
    expect(outlineOf(screen.getByRole('button', { name: 'Go' }))).toBeUndefined();
    await fireEvent(button, 'focus', { nativeEvent: { target: { matches: (q: string) => q === ':focus-visible' } } });
    expect(outlineOf(screen.getByRole('button', { name: 'Go' }))).toBe(2);
    await fireEvent(button, 'blur');
    expect(outlineOf(screen.getByRole('button', { name: 'Go' }))).toBeUndefined();
  });
});
