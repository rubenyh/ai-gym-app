import { DotLottieReact, type DotLottie } from '@lottiefiles/dotlottie-react';
import { useCallback } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import './lottie-runtime';
import { lottieSources, type LottieKind, useLottieMoment } from './use-lottie-moment';

type Props = {
  kind: LottieKind;
  onDone: () => void;
  accessibilityLabel: string;
};

/**
 * Web variant: lottie-react-native's web entry ignores `progress`, so under reduced motion we drive the
 * dotLottie player directly and set its last frame once loaded.
 */
export function LottieMoment({ kind, onDone, accessibilityLabel }: Props) {
  const { reduced, finish } = useLottieMoment(onDone);

  const bind = useCallback(
    (player: DotLottie | null) => {
      if (!player) return;
      const showLastFrame = () => player.setFrame(Math.max(0, player.totalFrames - 1));
      if (reduced) {
        if (player.isLoaded) showLastFrame();
        else player.addEventListener('load', showLastFrame);
      } else {
        player.addEventListener('complete', finish);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [reduced],
  );

  return (
    <Pressable
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      onPress={finish}
      style={styles.fill}>
      <DotLottieReact
        data={lottieSources[kind]}
        autoplay={!reduced}
        loop={false}
        dotLottieRefCallback={bind}
        style={styles.fill as object}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({ fill: { width: '100%', height: '100%' } });
