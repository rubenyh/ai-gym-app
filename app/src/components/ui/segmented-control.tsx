import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

/** Two or more exclusive options on a `backgroundSelected` track; the active one sits on `backgroundElement`. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel: string;
}) {
  const theme = useTheme();
  return (
    <View accessibilityRole="tablist" accessibilityLabel={accessibilityLabel} style={[styles.track, { backgroundColor: theme.backgroundSelected }]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            {...(Platform.OS === 'web' ? { 'aria-pressed': on } : {})}
            onPress={() => onChange(o.value)}
            style={[
              styles.option,
              on && { backgroundColor: theme.backgroundElement, borderBottomWidth: 2, borderBottomColor: theme.border },
            ]}>
            <ThemedText style={[styles.label, { color: on ? theme.text : theme.textSecondary }]}>{o.label}</ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 16 },
  option: { flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  label: { fontFamily: 'Nunito_800ExtraBold', fontSize: 15, lineHeight: 20, textAlign: 'center' },
});
