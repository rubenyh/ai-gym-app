import { Link, type Href } from 'expo-router';
import { TabList, TabSlot, TabTrigger, Tabs, type TabTriggerSlotProps } from 'expo-router/ui';
import { Pressable, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useFocusVisible } from '@/components/ui/pressable-button';
import { coachName, PetCharacter, petName } from '@/components/characters/characters';
import { Icon, type IconName } from '@/components/ui/icon';
import { useLocalQuery } from '@/db/repositories-context';
import { borderWidth, layout, radii } from '@/design/tokens';
import { useAccount } from '@/features/account/account-provider';
import { useTeam } from '@/features/account/team';
import { petStageForLevel } from '@/features/gamification/rules';
import { ActiveSessionBar } from '@/features/workouts/active-session-bar';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';
import { visibleTabs } from '@/navigation/tabs';

/*
 * Web tab shell: same TABS config (and availability rule) as native. Below `layout.railBreakpoint` it is a bottom bar in the page flow (the
 * native-tabs web fallback is a floating top bar that covered each screen's title on phone-width windows);
 * from `layout.railBreakpoint` up it is the design's left rail (wordmark, sections, team card, account row) with
 * content capped at `layout.desktopMaxWidth`.
 */

const webOnly = (style: object): ViewStyle => style as ViewStyle;

// `ref` is typed for a View component, not an instance; the trigger works without it.
function TabButton({
  label,
  icon,
  isFocused,
  vertical,
  ref: _ref,
  ...props
}: TabTriggerSlotProps & { label: string; icon: IconName; vertical: boolean }) {
  const theme = useTheme();
  const { focusVisible, onFocus, onBlur } = useFocusVisible();
  const color = isFocused ? theme.brand : theme.textSecondary;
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
          vertical ? styles.railItem : styles.tab,
          vertical && isFocused && { backgroundColor: theme.brandSoft },
          webOnly({ cursor: 'pointer' }),
          focusVisible && webOnly({ outlineStyle: 'solid', outlineWidth: 2, outlineColor: theme.brand, outlineOffset: 2 }),
        ].concat(hovered && !isFocused ? [{ backgroundColor: theme.backgroundSelected }] : []);
      }}>
      <View style={[!vertical && styles.iconPill, !vertical && isFocused && { backgroundColor: theme.brandSoft }]}>
        <Icon name={icon} color={color} />
      </View>
      {/* No line clamp: at 200 % zoom a truncated label ("I…") loses its meaning; it wraps instead. */}
      <ThemedText style={[vertical ? styles.railLabel : styles.tabLabel, { color }]}>{label}</ThemedText>
    </Pressable>
  );
}

/** Rail footer: the chosen pet and coach (opens "Tu equipo") and the account row (opens settings). */
function RailFooter() {
  const theme = useTheme();
  const t = useT();
  const { state } = useAccount();
  const team = useTeam();
  const summary = useLocalQuery((r) => r.rewardCache.get(), []);
  const level = summary?.level ?? 1;
  const name = state.kind === 'ready' ? state.account.profile.displayName : '';
  return (
    <>
      <Link href="/team" asChild>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={t('rail.team', { pet: petName(team.pet), level, coach: coachName(team.coach) })}
          // Link's Slot needs one flat style object, never an array.
          style={StyleSheet.flatten([styles.teamCard, { backgroundColor: theme.brandSoft }])}>
          <PetCharacter who={team.pet} stage={petStageForLevel(level)} mood="happy" size={56} forceStatic />
          <View style={styles.flexShrink}>
            <ThemedText style={styles.teamTitle}>{t('rail.petLevel', { pet: petName(team.pet), level })}</ThemedText>
            <ThemedText style={[styles.teamSub, { color: theme.textSecondary }]}>{t('rail.coachChange', { coach: coachName(team.coach) })}</ThemedText>
          </View>
        </Pressable>
      </Link>
      <Link href="/settings" asChild>
        <Pressable accessibilityRole="link" style={styles.userRow}>
          <View style={[styles.avatar, { backgroundColor: theme.brand }]}>
            <ThemedText style={[styles.avatarText, { color: theme.onBrand }]}>{name.slice(0, 1).toUpperCase()}</ThemedText>
          </View>
          <ThemedText style={styles.userText}>{t('rail.settings', { name })}</ThemedText>
        </Pressable>
      </Link>
    </>
  );
}

export default function AppTabs() {
  const { width } = useWindowDimensions();
  const theme = useTheme();
  const t = useT();
  const rail = width >= layout.railBreakpoint;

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
        {rail ? <ThemedText style={styles.wordmark}>AI Gym</ThemedText> : null}
        {visibleTabs().map((tab) => (
          <TabTrigger key={tab.name} name={tab.name} href={(tab.name === 'index' ? '/' : `/${tab.name}`) as Href} asChild>
            <TabButton label={t(tab.labelKey)} icon={tab.icon.web} vertical={rail} />
          </TabTrigger>
        ))}
        {rail ? <View style={styles.flex} /> : null}
        {rail ? <RailFooter /> : null}
      </View>
    </TabList>
  );

  const content = (
    <View style={[styles.flex, rail && styles.centered, { backgroundColor: theme.background }]}>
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
  flexShrink: { flexShrink: 1 },
  row: { flexDirection: 'row' },
  centered: { alignItems: 'center' },
  capped: { width: '100%', maxWidth: layout.desktopMaxWidth },
  // Wraps onto a second line only when the tabs do not fit (200 % zoom), so targets stay 44 px and labels whole.
  bar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-around',
    paddingHorizontal: 8,
    paddingTop: 8,
    paddingBottom: 12,
    borderTopWidth: borderWidth,
  },
  tab: { minWidth: 56, minHeight: 44, alignItems: 'center', gap: 2, paddingVertical: 2, borderRadius: radii.md },
  iconPill: { paddingHorizontal: 16, paddingVertical: 4, borderRadius: radii.pill },
  tabLabel: { fontFamily: 'Nunito_800ExtraBold', fontSize: 11, lineHeight: 14, textAlign: 'center' },
  // TabList's default style is a space-between row; the rail must override both.
  rail: {
    flexDirection: 'column',
    justifyContent: 'flex-start',
    width: layout.railWidth,
    gap: 6,
    paddingVertical: 24,
    paddingHorizontal: 16,
    borderRightWidth: borderWidth,
  },
  wordmark: { fontFamily: 'Nunito_900Black', fontSize: 22, lineHeight: 28, paddingHorizontal: 8, paddingBottom: 18 },
  railItem: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingHorizontal: 14, borderRadius: 14 },
  railLabel: { fontFamily: 'Nunito_800ExtraBold', fontSize: 16, lineHeight: 22, flexShrink: 1 },
  teamCard: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, paddingLeft: 4, paddingRight: 10, borderRadius: 18 },
  teamTitle: { fontFamily: 'Nunito_900Black', fontSize: 14, lineHeight: 19 },
  teamSub: { fontFamily: 'Nunito_700Bold', fontSize: 12, lineHeight: 16 },
  userRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 10, borderRadius: 14 },
  avatar: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: 'Nunito_900Black', fontSize: 14, lineHeight: 18 },
  userText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 15, lineHeight: 20, flexShrink: 1 },
});
