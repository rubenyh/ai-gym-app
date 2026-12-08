import LottieView from 'lottie-react-native';
import { Pressable, StyleSheet } from 'react-native';

import './lottie-runtime';
import { lottieSources, type LottieKind, useLottieMoment } from './use-lottie-moment';

type Props = {
  kind: LottieKind;
  onDone: () => void;
  accessibilityLabel: string;
};

/**
 * Authored, non-interactive celebration. Plays once; a tap anywhere skips it. `onDone` fires exactly once,
 * so it can never block navigation. Reduced motion shows the final frame.
 */
export function LottieMoment({ kind, onDone, accessibilityLabel }: Props) {
  const { reduced, finish } = useLottieMoment(onDone);
  return (
    <Pressable
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      onPress={finish}
      style={styles.fill}>
      <LottieView
        source={lottieSources[kind]}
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
