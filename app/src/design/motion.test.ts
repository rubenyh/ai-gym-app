import { renderHook } from '@testing-library/react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { useEntering, usePressSink } from './motion';

jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated'),
  useReducedMotion: jest.fn(),
}));

const reduced = useReducedMotion as jest.Mock;

describe('useEntering', () => {
  it('returns undefined under reduced motion', async () => {
    reduced.mockReturnValue(true);
    expect((await renderHook(() => useEntering('card'))).result.current).toBeUndefined();
  });

  it.each(['card', 'pop', 'rise'] as const)('returns an animation for %s otherwise', async (kind) => {
    reduced.mockReturnValue(false);
    expect((await renderHook(() => useEntering(kind, 80))).result.current).toBeDefined();
  });
});

describe('usePressSink', () => {
  it('exposes style and press handlers', async () => {
    reduced.mockReturnValue(false);
    const { result } = await renderHook(() => usePressSink());
    expect(result.current.animatedStyle).toBeDefined();
    expect(typeof result.current.onPressIn).toBe('function');
    expect(typeof result.current.onPressOut).toBe('function');
    expect(() => {
      result.current.onPressIn();
      result.current.onPressOut();
    }).not.toThrow();
  });
});
