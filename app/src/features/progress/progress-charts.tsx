import { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Line, Path, Polyline, Text as SvgText } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

import type { WeekConsistency } from './calc/consistency';

const FONT = 'Nunito_800ExtraBold';

/** Chart width follows its container; nothing is drawn until the first layout. */
function useWidth() {
  const [width, setWidth] = useState(0);
  return [width, (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width))] as const;
}

/** Bar with rounded top corners from y to the baseline. */
function bar(x: number, y: number, w: number, base: number): string {
  const r = Math.min(7, w / 2, base - y);
  return `M${x} ${base} V${y + r} a${r} ${r} 0 0 1 ${r} ${-r} h${w - 2 * r} a${r} ${r} 0 0 1 ${r} ${r} V${base} Z `;
}

/**
 * HANDOFF Progreso "Constancia": days trained per week (oldest left) against a dashed goal line. Weeks that met their
 * goal use the brand color; the others a soft green, never red (no guilt). Counts sit under the bars.
 */
export function ConsistencyChart({
  weeks,
  label,
  goalLabel,
  slots = 8,
}: {
  weeks: readonly WeekConsistency[];
  label: string;
  goalLabel: string;
  /** Bar positions; the newest week always takes the last one. */
  slots?: number;
}) {
  const theme = useTheme();
  const [width, onLayout] = useWidth();
  const height = 86;
  const top = 14;
  const base = height - 2;
  const goal = weeks[weeks.length - 1]?.targetDays ?? 0;
  const max = Math.max(goal, ...weeks.map((w) => w.days), 1);
  const slot = width / slots;
  const barWidth = Math.min(28, slot * 0.7);
  const y = (v: number) => base - (v / max) * (base - top);
  const offset = slots - weeks.length; // right-align: the current week is always the last slot
  let met = '';
  let missed = '';
  weeks.forEach((w, i) => {
    if (w.days === 0) return;
    const d = bar((offset + i) * slot + (slot - barWidth) / 2, y(w.days), barWidth, base);
    if (w.achieved) met += d;
    else missed += d;
  });
  return (
    <View>
      <View onLayout={onLayout} accessible accessibilityRole="image" accessibilityLabel={label} style={{ height }}>
        {width > 0 ? (
          <Svg width={width} height={height} aria-hidden>
            <Line x1={0} y1={y(goal)} x2={width} y2={y(goal)} stroke={theme.textSecondary} strokeWidth={1.5} strokeDasharray="4 4" />
            <SvgText x={width} y={y(goal) - 4} textAnchor="end" fontSize={11} fontFamily={FONT} fill={theme.textSecondary}>
              {goalLabel}
            </SvgText>
            {met ? <Path d={met} fill={theme.brand} /> : null}
            {missed ? <Path d={missed} fill={theme.missedBar} /> : null}
            {weeks.map((w, i) =>
              w.days === 0 ? (
                <Line
                  key={w.weekStart}
                  x1={(offset + i) * slot + (slot - barWidth) / 2 + 4}
                  x2={(offset + i) * slot + (slot + barWidth) / 2 - 4}
                  y1={base - 1}
                  y2={base - 1}
                  stroke={theme.track}
                  strokeWidth={3}
                  strokeLinecap="round"
                />
              ) : null,
            )}
          </Svg>
        ) : null}
      </View>
      <View style={styles.counts} aria-hidden importantForAccessibility="no-hide-descendants">
        {Array.from({ length: slots }, (_, i) => {
          const w = weeks[i - offset];
          return (
            <ThemedText key={i} themeColor="textSecondary" style={styles.count}>
              {w ? w.days : ''}
            </ThemedText>
          );
        })}
      </View>
    </View>
  );
}

/**
 * HANDOFF Progreso best-set line: one point per session, oldest left, the latest ringed in warm. Two light rules mark
 * the lowest and highest values with their labels.
 */
export function BestSetChart({ values, formatValue, label }: { values: readonly number[]; formatValue: (v: number) => string; label: string }) {
  const theme = useTheme();
  const [width, onLayout] = useWidth();
  const height = 110;
  const left = 34;
  const right = 10;
  const top = 14;
  const bottom = height - 20;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || 1;
  const step = values.length > 1 ? (width - left - right) / (values.length - 1) : 0;
  const px = (i: number) => (values.length > 1 ? left + i * step : (left + width - right) / 2);
  const py = (v: number) => (hi === lo ? (top + bottom) / 2 : bottom - ((v - lo) / span) * (bottom - top));
  const points = values.map((v, i) => `${px(i)},${py(v)}`).join(' ');
  const last = values.length - 1;
  const marks = hi === lo ? [lo] : [lo, hi];
  return (
    <View onLayout={onLayout} accessible accessibilityRole="image" accessibilityLabel={label} style={{ height }}>
      {width > 0 ? (
        <Svg width={width} height={height} aria-hidden>
          {marks.map((v) => (
            <Line key={`l${v}`} x1={left - 8} y1={py(v)} x2={width} y2={py(v)} stroke={theme.backgroundSelected} strokeWidth={1.5} />
          ))}
          {marks.map((v) => (
            <SvgText key={`t${v}`} x={0} y={py(v) + 4} fontSize={11} fontFamily={FONT} fill={theme.textSecondary}>
              {formatValue(v)}
            </SvgText>
          ))}
          {values.length > 1 ? (
            <Polyline points={points} fill="none" stroke={theme.brand} strokeWidth={3.5} strokeLinejoin="round" strokeLinecap="round" />
          ) : null}
          {values.slice(0, -1).map((v, i) => (
            <Circle key={i} cx={px(i)} cy={py(v)} r={4.5} fill={theme.brand} />
          ))}
          <Circle cx={px(last)} cy={py(values[last])} r={7} fill={theme.backgroundElement} stroke={theme.warm} strokeWidth={3.5} />
        </Svg>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  counts: { flexDirection: 'row' },
  count: { flex: 1, textAlign: 'center', fontFamily: 'Nunito_800ExtraBold', fontSize: 12, lineHeight: 16, fontVariant: ['tabular-nums'] },
});
