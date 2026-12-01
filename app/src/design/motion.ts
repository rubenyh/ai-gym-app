import { useCallback, useMemo } from 'react';
import { Platform } from 'react-native';
import {
  Easing,
  FadeInDown,
  Keyframe,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  ZoomIn,
} from 'react-native-reanimated';

import { ledge, motion } from './tokens';

export type EnteringKind = 'card' | 'pop' | 'rise';

/*
 * Web: Reanimated 4.7 runs a custom Keyframe entering as a generated CSS animation (`REA-ENTERING-*`) and, once it
 * ends, a cleanup that calls setElementPosition(), pinning the element with position:absolute and the top/left/
 * width/height it had at that moment. Cards then ignored window resizes and overlapped their siblings.
 * Predefined animations skip that cleanup, so web uses the closest presets (opacity/transform only).
 */
function buildWebEntering(kind: EnteringKind, delayMs: number) {
  // CSS ease-out-quad; a bezier easing is the only custom easing Reanimated converts on web.
  const out = Easing.bezier(0.25, 0.46, 0.45, 0.94);
  const preset = kind === 'pop' ? ZoomIn.duration(motion.slow) : FadeInDown.duration(motion.base);
  return preset.easing(out).delay(delayMs).reduceMotion(ReduceMotion.System);
}

function buildEntering(kind: EnteringKind, delayMs: number) {
  if (Platform.OS === 'web') return buildWebEntering(kind, delayMs);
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
