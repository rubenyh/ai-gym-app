import { Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui';
import { BottomTabInset, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useLocalQuery } from '@/db/repositories-context';
import { useT } from '@/i18n';

import { openLogger } from './start-session';

/**
 * Persistent resume affordance shown over every tab while a workout is active (SCREENS_AND_FLOWS.md
 * Navigation, SESSION-03). The logger itself opens above the tab shell.
 */
export function ActiveSessionBar({ align = 'stretch' }: { align?: 'stretch' | 'end' } = {}) {
  const theme = useTheme();
  const t = useT();
  const active = useLocalQuery((r) => {
    const s = r.sessions.active();
    return s ? { id: s.id, name: s.name } : null;
  }, []);
  const insets = useSafeAreaInsets();
  if (!active) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('session.bar.resumeLabel', { name: active.name })}
      onPress={() => openLogger(active.id)}
      style={[styles.wrap, align === 'end' && styles.wrapEnd, { bottom: BottomTabInset + insets.bottom + Spacing.two }]}>
      <Card tone="brand" style={styles.bar}>
        <ThemedText type="smallBold" style={[styles.grow, { color: theme.onBrand }]}>
          {t('session.bar.inProgress', { name: active.name })}
        </ThemedText>
        <ThemedText type="smallBold" style={[styles.action, { color: theme.onBrand }]}>
          {t('session.bar.resume')}
        </ThemedText>
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // A positive base width makes `flexWrap` work: when label (140) + gap + Resume no longer fit (e.g. 200 % zoom),
  // Resume drops to its own line and the label takes the full width (~2 lines, whole words). At 390 px both fit.
  grow: { flexGrow: 1, flexShrink: 1, flexBasis: 140, minWidth: 0 },
  action: { flexShrink: 0 },
  wrap: { position: 'absolute', left: Spacing.three, right: Spacing.three },
  wrapEnd: { left: undefined, width: 360, maxWidth: '100%' },
  bar: {
    minHeight: 48,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
});
