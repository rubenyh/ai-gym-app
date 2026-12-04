import { useEffect, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

import { motion } from './tokens';

/**
 * Counts from 0 up to `target` over `durationMs` (ease-out) on animation frames. Display only: callers keep
 * the real value. Under reduced motion it returns `target` immediately.
 */
export function useCountUp(target: number, durationMs: number = motion.slow * 2): number {
  const reduced = useReducedMotion();
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (reduced) return;
    const start = Date.now();
    let frame = 0;
    const tick = () => {
      const t = Math.min(1, (Date.now() - start) / durationMs);
      setValue(Math.round(target * (1 - (1 - t) * (1 - t))));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [reduced, target, durationMs]);

  return reduced ? target : value;
}
