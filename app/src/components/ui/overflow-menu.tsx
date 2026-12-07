import { useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { borderWidth, minTouchTarget } from '@/design/tokens';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';

import { Icon } from './icon';

export type OverflowItem = { label: string; onPress: () => void; destructive?: boolean; disabled?: boolean };

/** Three-dot 44 × 44 button that opens a bottom sheet of actions. The sheet closes before the action runs. */
export function OverflowMenu({ accessibilityLabel, items }: { accessibilityLabel: string; items: OverflowItem[] }) {
  const t = useT();
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const choose = (item: OverflowItem) => {
    setOpen(false);
    item.onPress();
  };
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        {...(Platform.OS === 'web' ? { 'aria-haspopup': 'menu', 'aria-expanded': open } : {})}
        onPress={() => setOpen(true)}
        style={[styles.button, { backgroundColor: theme.backgroundSelected }]}>
        <Icon name="more" size={20} color={theme.text} />
      </Pressable>
      <Modal transparent visible={open} animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable accessibilityLabel={t('menu.close')} onPress={() => setOpen(false)} style={[styles.backdrop, { backgroundColor: theme.scrim }]} />
        <SafeAreaView edges={['bottom']} style={[styles.sheet, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
          <ScrollView accessibilityRole="menu" aria-label={accessibilityLabel} contentContainerStyle={styles.list}>
            {items.map((item) => (
              <Pressable
                key={item.label}
                accessibilityRole="menuitem"
                accessibilityState={{ disabled: !!item.disabled }}
                disabled={item.disabled}
                onPress={() => choose(item)}
                style={({ pressed }) => [styles.item, { borderBottomColor: theme.border }, pressed && { backgroundColor: theme.backgroundSelected }, item.disabled && styles.disabled]}>
                <ThemedText style={[styles.label, { color: item.destructive ? theme.danger : theme.text }]}>{item.label}</ThemedText>
              </Pressable>
            ))}
            <Pressable accessibilityRole="button" onPress={() => setOpen(false)} style={styles.item}>
              <ThemedText style={[styles.label, { color: theme.textSecondary }]}>{t('menu.cancel')}</ThemedText>
            </Pressable>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  button: { width: minTouchTarget, height: minTouchTarget, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  backdrop: { ...StyleSheet.absoluteFill },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: '80%',
    alignSelf: 'center',
    width: '100%',
    maxWidth: 560,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth,
    borderBottomWidth: 0,
  },
  list: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 },
  item: { minHeight: 52, justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  label: { fontFamily: 'Nunito_800ExtraBold', fontSize: 16, lineHeight: 22 },
  disabled: { opacity: 0.4 },
});
