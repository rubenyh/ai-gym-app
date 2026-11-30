import LottieView from 'lottie-react-native';
import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import './lottie-runtime';

const sources = {
  burst: require('../../../assets/lottie/burst.json'),
  week: require('../../../assets/lottie/week-complete.json'),
};

type Props = {
  kind: keyof typeof sources;
  onDone: () => void;
  accessibilityLabel: string;
};

/**
 * Authored, non-interactive celebration. Plays once; a tap anywhere skips it. `onDone` fires exactly once
 * (end, tap or reduced motion), so it can never block navigation. Reduced motion shows the final frame.
 */
export function LottieMoment({ kind, onDone, accessibilityLabel }: Props) {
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

  return (
    <Pressable
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      onPress={finish}
      style={styles.fill}>
      <LottieView
        source={sources[kind]}
        autoPlay={!reduced}
        loop={false}
        progress={reduced ? 1 : undefined}
        onAnimationFinish={finish}
        style={styles.fill}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({ fill: { width: '100%', height: '100%' } });
