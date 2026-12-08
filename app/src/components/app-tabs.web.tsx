import type { Href } from 'expo-router';
import { TabList, TabSlot, TabTrigger, Tabs, type TabTriggerSlotProps } from 'expo-router/ui';
import { Pressable, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useFocusVisible } from '@/components/ui/pressable-button';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { borderWidth, radii } from '@/design/tokens';
import { ActiveSessionBar } from '@/features/workouts/active-session-bar';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';
import { TABS } from '@/navigation/tabs';

/*
 * Web tab shell: same TABS config as native. Below RAIL_MIN_WIDTH it is a bottom bar in the page flow (the
 * native-tabs web fallback is a floating top bar that covered each screen's title on phone-width windows);
 * from RAIL_MIN_WIDTH up it is a left side rail with the wordmark and content capped at MaxContentWidth.
 */
const RAIL_MIN_WIDTH = 1024;
const RAIL_WIDTH = 240;

const webOnly = (style: object): ViewStyle => style as ViewStyle;

// `ref` is typed for a View component, not an instance; the trigger works without it.
function TabButton({ label, isFocused, vertical, ref: _ref, ...props }: TabTriggerSlotProps & { label: string; vertical: boolean }) {
  const theme = useTheme();
  const { focusVisible, onFocus, onBlur } = useFocusVisible();
  return (
    <Pressable
      {...props}
      accessibilityRole="tab"
      aria-selected={isFocused}
      aria-current={isFocused ? 'page' : undefined}
      onFocus={onFocus}
      onBlur={onBlur}
      style={(state) => {
        const hovered = (state as { hovered?: boolean }).hovered;
        return [
          styles.tab,
          vertical && styles.tabVertical,
          webOnly({ cursor: 'pointer' }),
          focusVisible && webOnly({ outlineStyle: 'solid', outlineWidth: 2, outlineColor: theme.brand, outlineOffset: 2 }),
        ].concat(hovered && !isFocused ? [{ backgroundColor: theme.backgroundSelected }] : []);
      }}>
      <View
        style={[
          styles.pill,
          vertical && styles.pillVertical,
          { backgroundColor: isFocused ? theme.brand : 'transparent' },
        ]}>
        {/* No line clamp: at 200 % zoom a truncated label ("I…") loses its meaning; it wraps instead. */}
        <ThemedText type="smallBold" style={{ color: isFocused ? theme.onBrand : theme.textSecondary }}>
          {label}
        </ThemedText>
      </View>
    </Pressable>
  );
}

export default function AppTabs() {
  const { width } = useWindowDimensions();
  const theme = useTheme();
  const t = useT();
  const rail = width >= RAIL_MIN_WIDTH;

  const list = (
    <TabList asChild>
      <View
        accessible
        role="tablist"
        aria-label={t('tabs.mainLabel')}
        aria-orientation={rail ? 'vertical' : 'horizontal'}
        // Slot children must get one flat style object, never an array.
        style={StyleSheet.flatten([
          rail ? styles.rail : styles.bar,
          { backgroundColor: theme.backgroundElement, borderColor: theme.border },
        ])}>
        {rail ? (
          <ThemedText type="heading" style={styles.wordmark}>
            AI Gym
          </ThemedText>
        ) : null}
        {TABS.map((tab) => (
          <TabTrigger key={tab.name} name={tab.name} href={(tab.name === 'index' ? '/' : `/${tab.name}`) as Href} asChild>
            <TabButton label={t(tab.labelKey)} vertical={rail} />
          </TabTrigger>
        ))}
      </View>
    </TabList>
  );

  const content = (
    <View style={[styles.flex, rail && styles.centered]}>
      <View style={[styles.flex, rail && styles.capped]}>
        <TabSlot style={styles.flex} />
        <ActiveSessionBar align={rail ? 'end' : 'stretch'} />
      </View>
    </View>
  );

  return (
    <Tabs style={[styles.flex, rail && styles.row]}>
      {rail ? list : null}
      {content}
      {rail ? null : list}
    </Tabs>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row' },
  centered: { alignItems: 'center' },
  capped: { width: '100%', maxWidth: MaxContentWidth },
  // Wraps onto a second line only when the tabs do not fit (200 % zoom), so targets stay 44 px and labels whole.
  bar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: Spacing.one,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    borderTopWidth: borderWidth,
  },
  // TabList's default style is a space-between row; the rail must override both.
  rail: {
    flexDirection: 'column',
    justifyContent: 'flex-start',
    width: RAIL_WIDTH,
    gap: Spacing.one,
    padding: Spacing.three,
    borderRightWidth: borderWidth,
  },
  wordmark: { marginBottom: Spacing.three, paddingHorizontal: Spacing.two },
  tab: { flexShrink: 1, minWidth: 44, maxWidth: '100%', borderRadius: radii.md },
  tabVertical: { flexShrink: 0, alignSelf: 'stretch' },
  pill: { minHeight: 44, paddingHorizontal: Spacing.two, borderRadius: radii.md, justifyContent: 'center', alignItems: 'center' },
  pillVertical: { alignItems: 'flex-start', paddingHorizontal: Spacing.three },
});
