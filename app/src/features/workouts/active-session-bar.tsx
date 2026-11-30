import { Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui';
import { BottomTabInset, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useLocalQuery } from '@/db/repositories-context';

import { openLogger } from './start-session';

/**
 * Persistent resume affordance shown over every tab while a workout is active (SCREENS_AND_FLOWS.md
 * Navigation, SESSION-03). The logger itself opens above the tab shell.
 */
export function ActiveSessionBar({ align = 'stretch' }: { align?: 'stretch' | 'end' } = {}) {
  const theme = useTheme();
  const active = useLocalQuery((r) => {
    const s = r.sessions.active();
    return s ? { id: s.id, name: s.name } : null;
  }, []);
  const insets = useSafeAreaInsets();
  if (!active) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Resume active workout ${active.name}`}
      onPress={() => openLogger(active.id)}
      style={[styles.wrap, align === 'end' && styles.wrapEnd, { bottom: BottomTabInset + insets.bottom + Spacing.two }]}>
      <Card tone="brand" style={styles.bar}>
        <ThemedText type="smallBold" numberOfLines={1} style={[styles.grow, { color: theme.onBrand }]}>
          Workout in progress · {active.name}
        </ThemedText>
        <ThemedText type="smallBold" style={{ color: theme.onBrand }}>
          Resume
        </ThemedText>
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  wrap: { position: 'absolute', left: Spacing.three, right: Spacing.three },
  wrapEnd: { left: undefined, width: 360, maxWidth: '100%' },
  bar: {
    minHeight: 48,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
});
