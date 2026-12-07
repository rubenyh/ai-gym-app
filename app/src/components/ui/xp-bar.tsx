import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { motion, radii } from '@/design/tokens';
import { useTheme } from '@/hooks/use-theme';

export function clampProgress(value: number, max: number) {
  const safeMax = Math.max(0, max);
  return { max: safeMax, now: Math.min(Math.max(0, value), safeMax) };
}

/** `label` is the visible XP text ("340 / 500 XP"), shown once per screen; `title` (e.g. the level) sits on its left. */
export function XpBar({ value, max, label, title }: { value: number; max: number; label: string; title?: string }) {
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
      accessibilityLabel={title ? `${title}, ${label}` : label}
      accessibilityValue={{ min: 0, max: safeMax, now }}
      style={styles.root}>
      <View style={styles.header}>
        {title ? <ThemedText style={styles.title}>{title}</ThemedText> : null}
        <ThemedText type="smallBold" themeColor="textSecondary" style={styles.value}>
          {label}
        </ThemedText>
      </View>
      <View style={[styles.track, { backgroundColor: theme.track }]}>
        <Animated.View style={[styles.fill, { backgroundColor: theme.brand }, fillStyle]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 6 },
  header: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', columnGap: 8 },
  title: { fontFamily: 'Nunito_900Black', fontSize: 20, lineHeight: 26 },
  value: { fontVariant: ['tabular-nums'], marginLeft: 'auto' },
  track: { height: 14, borderRadius: radii.pill, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radii.pill },
});
