import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedProps, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { motion } from '@/design/tokens';
import { useTheme } from '@/hooks/use-theme';

import { clampProgress } from './xp-bar';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const STROKE = 10;

export function ProgressRing({
  value,
  max,
  size = 88,
  label,
  children,
}: {
  value: number;
  max: number;
  size?: number;
  label: string;
  children?: ReactNode;
}) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const { max: safeMax, now } = clampProgress(value, max);
  const fraction = safeMax > 0 ? now / safeMax : 0;
  const radius = (size - STROKE) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = useSharedValue(fraction);

  useEffect(() => {
    progress.set(reduced ? fraction : withTiming(fraction, { duration: motion.slow }));
  }, [fraction, reduced, progress]);

  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: circumference * (1 - progress.get()) }));

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: safeMax, now }}
      style={{ width: size, height: size }}>
      <Svg width={size} height={size} style={styles.svg}>
        <Circle cx={size / 2} cy={size / 2} r={radius} stroke={theme.backgroundSelected} strokeWidth={STROKE} fill="none" />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={theme.brand}
          strokeWidth={STROKE}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={circumference}
          animatedProps={animatedProps}
          // Start at 12 o'clock. An SVG transform string, not rotation/origin: on web those reach the DOM as
          // invalid `rotation`/`transform-origin` attributes and the arc started at 3 o'clock.
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={styles.center}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  svg: { position: 'absolute' },
  center: { ...StyleSheet.absoluteFill as object, alignItems: 'center', justifyContent: 'center' },
});
