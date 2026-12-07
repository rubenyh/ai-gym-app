import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { borderWidth, layout, typography } from '@/design/tokens';
import { useTheme } from '@/hooks/use-theme';

/** Caption label over a tabular number (20 phone / 30 desktop) with a small unit (inline, or below when long); the number never wraps. */
export function StatTile({ label, value, unit, unitBelow = false }: { label: string; value: string; unit?: string; unitBelow?: boolean }) {
  const theme = useTheme();
  const desktop = useWindowDimensions().width >= layout.railBreakpoint;
  const size = desktop ? { fontSize: 30, lineHeight: 36 } : { fontSize: 20, lineHeight: 26 };
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}${unit ? ` ${unit}` : ''}`}
      style={[styles.tile, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      <ThemedText style={[typography.caption, { color: theme.textSecondary }]} numberOfLines={1}>
        {label}
      </ThemedText>
      <ThemedText style={[styles.value, size]} numberOfLines={1}>
        {value}
        {unit && !unitBelow ? <ThemedText style={styles.unit}> {unit}</ThemedText> : null}
      </ThemedText>
      {/* A long unit ("kg·reps") gets its own line: inline it would cut the number in a 390 px tile. */}
      {unit && unitBelow ? (
        <ThemedText style={[styles.unit, { color: theme.textSecondary }]} numberOfLines={1}>
          {unit}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { flex: 1, minWidth: 0, gap: 2, padding: 10, borderRadius: 18, borderWidth },
  value: { fontFamily: 'Nunito_900Black', fontVariant: ['tabular-nums'] },
  unit: { fontFamily: 'Nunito_800ExtraBold', fontSize: 14 },
});
