import { useEffect, useRef } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

export const lottieSources = {
  burst: require('../../../assets/lottie/burst.json'),
  week: require('../../../assets/lottie/week-complete.json'),
};

export type LottieKind = keyof typeof lottieSources;

/**
 * Shared lifecycle: `finish` calls `onDone` exactly once (end, tap or reduced motion);
 * under reduced motion it is called right after mount.
 */
export function useLottieMoment(onDone: () => void) {
  const reduced = useReducedMotion();
  const done = useRef(false);
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  });

  const finish = () => {
    if (done.current) return;
    done.current = true;
    onDoneRef.current();
  };

  useEffect(() => {
    if (reduced) finish();
  }, [reduced]);

  return { reduced, finish };
}
