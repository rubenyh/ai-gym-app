import { renderHook } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { Keyframe, useReducedMotion } from 'react-native-reanimated';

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

describe('useEntering on web', () => {
  afterEach(() => jest.restoreAllMocks());

  // Reanimated 4.7 web: a custom Keyframe entering ends with a cleanup that pins the element with
  // position:absolute + fixed top/left/width/height. Predefined animations never reach that path.
  it.each(['card', 'pop', 'rise'] as const)('uses a predefined (non-Keyframe) animation for %s', async (kind) => {
    jest.replaceProperty(Platform, 'OS', 'web');
    reduced.mockReturnValue(false);
    const entering = (await renderHook(() => useEntering(kind, 80))).result.current;
    expect(entering).toBeDefined();
    expect(entering).not.toBeInstanceOf(Keyframe);
  });

  it('still returns undefined under reduced motion', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    reduced.mockReturnValue(true);
    expect((await renderHook(() => useEntering('pop'))).result.current).toBeUndefined();
  });

  it('keeps the Keyframe animations on native', async () => {
    reduced.mockReturnValue(false);
    expect((await renderHook(() => useEntering('card'))).result.current).toBeInstanceOf(Keyframe);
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
