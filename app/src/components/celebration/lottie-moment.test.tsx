import { fireEvent, render, screen } from '@testing-library/react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { LottieMoment } from './lottie-moment';

jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated'),
  useReducedMotion: jest.fn(),
}));

const reduced = useReducedMotion as jest.Mock;

describe('LottieMoment', () => {
  it('under reduced motion shows the final frame and finishes immediately, once', async () => {
    reduced.mockReturnValue(true);
    const onDone = jest.fn();
    await render(<LottieMoment kind="burst" onDone={onDone} accessibilityLabel="Level up" />);
    expect(onDone).toHaveBeenCalledTimes(1);
    const lottie = screen.getByTestId('lottie');
    expect(lottie.props.autoPlay).toBe(false);
    expect(lottie.props.progress).toBe(1);
  });

  it('tap stops it and calls onDone once', async () => {
    reduced.mockReturnValue(false);
    const onDone = jest.fn();
    await render(<LottieMoment kind="week" onDone={onDone} accessibilityLabel="Week complete" />);
    expect(onDone).not.toHaveBeenCalled();
    expect(screen.getByTestId('lottie').props.autoPlay).toBe(true);
    const moment = screen.getByLabelText('Week complete');
    await fireEvent.press(moment);
    await fireEvent.press(moment);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('calls onDone once when the animation finishes, then ignores a tap', async () => {
    reduced.mockReturnValue(false);
    const onDone = jest.fn();
    await render(<LottieMoment kind="burst" onDone={onDone} accessibilityLabel="x" />);
    screen.getByTestId('lottie').props.onAnimationFinish(false);
    await fireEvent.press(screen.getByLabelText('x'));
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
