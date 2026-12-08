import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { motion } from '@/design/tokens';
import { useTheme } from '@/hooks/use-theme';

export function clampProgress(value: number, max: number) {
  const safeMax = Math.max(0, max);
  return { max: safeMax, now: Math.min(Math.max(0, value), safeMax) };
}

export function XpBar({ value, max, label }: { value: number; max: number; label: string }) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const { max: safeMax, now } = clampProgress(value, max);
  const fraction = safeMax > 0 ? now / safeMax : 0;
  const width = useSharedValue(fraction);

  useEffect(() => {
    width.set(reduced ? fraction : withTiming(fraction, { duration: motion.slow }));
  }, [fraction, reduced, width]);

  const fillStyle = useAnimatedStyle(() => ({ width: `${width.get() * 100}%` }));

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: safeMax, now }}
      style={styles.root}>
      <ThemedText type="smallBold">{label}</ThemedText>
      <View style={[styles.track, { backgroundColor: theme.backgroundSelected }]}>
        <Animated.View style={[styles.fill, { backgroundColor: theme.warm }, fillStyle]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 4 },
  track: { height: 14, borderRadius: 7, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 7 },
});
