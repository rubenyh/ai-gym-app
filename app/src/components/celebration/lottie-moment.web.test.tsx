import { render, screen } from '@testing-library/react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { LottieMoment } from './lottie-moment.web';

const mockPlayer = {
  isLoaded: true,
  totalFrames: 40,
  setFrame: jest.fn(),
  addEventListener: jest.fn(),
};
let mockProps: Record<string, unknown> = {};

jest.mock('./lottie-runtime', () => ({}));
jest.mock('@lottiefiles/dotlottie-react', () => ({
  DotLottieReact: (props: Record<string, unknown>) => {
    mockProps = props;
    (props.dotLottieRefCallback as Function)(mockPlayer);
    return null;
  },
}));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated'),
  useReducedMotion: jest.fn(),
}));

describe('LottieMoment (web)', () => {
  beforeEach(() => jest.clearAllMocks());

  it('under reduced motion sets the last frame, never autoplays or passes progress, and finishes once', async () => {
    (useReducedMotion as jest.Mock).mockReturnValue(true);
    const onDone = jest.fn();
    await render(<LottieMoment kind="burst" onDone={onDone} accessibilityLabel="x" />);
    expect(mockPlayer.setFrame).toHaveBeenCalledWith(39);
    expect(mockProps.autoplay).toBe(false);
    expect('progress' in mockProps).toBe(false);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('x')).toBeTruthy();
  });

  it('otherwise autoplays and finishes on complete', async () => {
    (useReducedMotion as jest.Mock).mockReturnValue(false);
    const onDone = jest.fn();
    await render(<LottieMoment kind="week" onDone={onDone} accessibilityLabel="y" />);
    expect(mockProps.autoplay).toBe(true);
    expect(mockPlayer.setFrame).not.toHaveBeenCalled();
    const complete = mockPlayer.addEventListener.mock.calls.find(([e]) => e === 'complete')![1];
    complete();
    complete();
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
