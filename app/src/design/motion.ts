import { useCallback, useMemo } from 'react';
import {
  Easing,
  Keyframe,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { ledge, motion } from './tokens';

export type EnteringKind = 'card' | 'pop' | 'rise';

function buildEntering(kind: EnteringKind, delayMs: number) {
  const out = Easing.out(Easing.quad);
  const frames =
    kind === 'pop'
      ? new Keyframe({
          0: { opacity: 0, transform: [{ scale: 0.6 }] },
          60: { opacity: 1, transform: [{ scale: 1.08 }], easing: out },
          100: { opacity: 1, transform: [{ scale: 1 }] },
        }).duration(motion.slow)
      : kind === 'rise'
        ? new Keyframe({
            0: { opacity: 0, transform: [{ translateY: 16 }] },
            100: { opacity: 1, transform: [{ translateY: 0 }], easing: out },
          }).duration(motion.base)
        : new Keyframe({
            0: { opacity: 0, transform: [{ translateY: 8 }, { scale: 0.98 }] },
            100: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }], easing: out },
          }).duration(motion.base);
  return frames.delay(delayMs).reduceMotion(ReduceMotion.System);
}

/** Entering animation for `<Animated.View entering={...}>`; `undefined` under reduced motion. */
export function useEntering(kind: EnteringKind, delayMs = 0) {
  const reduced = useReducedMotion();
  return useMemo(() => (reduced ? undefined : buildEntering(kind, delayMs)), [reduced, kind, delayMs]);
}

/** Sinks a 3D button into its ledge while pressed. Static under reduced motion. */
export function usePressSink() {
  const reduced = useReducedMotion();
  const sink = useSharedValue(0);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ translateY: sink.value }] }));
  const onPressIn = useCallback(() => {
    if (!reduced) sink.set(withSpring(ledge, motion.spring.press));
  }, [reduced, sink]);
  const onPressOut = useCallback(() => {
    if (!reduced) sink.set(withSpring(0, motion.spring.press));
  }, [reduced, sink]);
  return { animatedStyle, onPressIn, onPressOut };
}
