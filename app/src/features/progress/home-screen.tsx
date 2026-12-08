import { router, useIsFocused } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CoachCharacter, PetCharacter, petName, petStageName } from '@/components/characters/characters';
import { Card, Icon, ListRow, PressableButton, ProgressRing, XpBar } from '@/components/ui';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useLocalQuery } from '@/db/repositories-context';
import { useLocale, useT, type Locale, type Translate } from '@/i18n';
import { useEntering } from '@/design/motion';
import { borderWidth, radii, spacing, typography } from '@/design/tokens';
import { useIsDesktop } from '@/hooks/use-desktop';
import { useTheme } from '@/hooks/use-theme';
import { formatVolume } from '@/domain/units';
import { postDay } from '@/features/community/session-post-card';
import { routineMinutes, sessionStats } from '@/features/workouts/common';
import { useAccount } from '@/features/account/account-provider';
import { CelebrationOverlay } from '@/features/gamification/celebration-overlay';
import { openLogger, useStartSession } from '@/features/workouts/start-session';
import { useTeam } from '@/features/account/team';

import { weeklyConsistency, weekStreak } from './calc/consistency';
import { addDays, isoWeekday, weekStart } from './calc/dates';
import { completedHistory, isQualifyingSession, sessionLocalDate } from './calc/history';
import { Muted } from './ui';
import { useProgressData } from './use-progress-data';

export function HomeScreen() {
  const t = useT();
  const locale = useLocale();
  const theme = useTheme();
  const team = useTeam();
  const { state } = useAccount();
  const name = state.kind === 'ready' ? state.account.profile.displayName : null;
  const { sessions, goals, unit, progression: p, today } = useProgressData();
  const desktop = useIsDesktop();
  const start = useStartSession();
  // Tabs stay mounted: show the static pet while Home is hidden so no Rive render loop runs off-screen.
  const focused = useIsFocused();

  const active = useLocalQuery((r) => r.sessions.active(), []);
  const weekday = isoWeekday(today);
  const planned = useLocalQuery(
    (r) => {
      const program = r.programs.active();
      const day = program?.days.find((d) => d.weekday === weekday);
      const routine = day ? r.routines.get(day.routineId) : null;
      return program ? { program, routine: routine && !routine.archived ? routine : null } : null;
    },
    [weekday],
  );
  // Full-history calc: Home re-renders on every logger write (active/planned reads), so memoize it.
  const weeks = useMemo(() => weeklyConsistency(sessions, goals, today), [sessions, goals, today]);
  const week = weeks[0];
  const streak = weekStreak(weeks);
  const thisWeek = week && week.weekStart === weekStart(today) ? week : null;
  const trainedToday = useMemo(() => sessions.some((s) => s.localDate === today), [sessions, today]);
  const enter = [useEntering('card', 0), useEntering('card', 60), useEntering('card', 120), useEntering('card', 180)];
  const pending = t('common.pending');
  const routine = planned?.routine ?? null;
  const tip = active ? 'home.coachTip.active' : routine ? 'home.coachTip.planned' : planned ? 'home.coachTip.rest' : 'home.coachTip.idle';

  const toNext = Math.max(0, p.xpForNextLevel - p.xpIntoLevel);
  // One main action: resume, start today's routine or start an empty workout. Desktop shows it in the header.
  const action = active
    ? { label: t('home.resume', { name: active.name }), onPress: () => openLogger(active.id), testID: 'resume-session', variant: 'primary' as const }
    : routine && planned
      ? { label: t('home.startRoutine', { name: routine.name }), onPress: () => start(routine.id), testID: 'start-planned', variant: 'primary' as const }
      : { label: t('home.startEmpty'), onPress: () => start(), testID: 'start-empty', variant: planned ? ('secondary' as const) : ('primary' as const) };
  const actionButton = desktop ? null : <PressableButton size="lg" {...action} />;
  const monday = weekStart(today);
  const trainedDays = useMemo(
    () => new Set(sessions.filter(isQualifyingSession).map(sessionLocalDate).filter((d): d is string => !!d && weekStart(d) === monday)),
    [sessions, monday],
  );
  const recent = useMemo(() => completedHistory(sessions).slice(0, 3), [sessions]);
  const dateLine = useMemo(() => {
    const text = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${today}T12:00:00Z`));
    // Spanish reads "Domingo 6 de diciembre" (no comma after the weekday), as in the design.
    const clean = locale === 'es' ? text.replace(',', '') : text;
    return clean.charAt(0).toUpperCase() + clean.slice(1);
  }, [locale, today]);

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['top', 'left', 'right']}>
        <ScrollView contentContainerStyle={desktop ? styles.contentDesktop : styles.content}>
          <View style={styles.header}>
            <View style={styles.flex}>
              <ThemedText type="smallBold" themeColor="textSecondary">
                {dateLine}
              </ThemedText>
              <ThemedText style={styles.greeting} accessibilityRole="header">
                {name ? t('home.greeting', { name }) : t('tabs.home')}
              </ThemedText>
            </View>
            {desktop ? (
              <PressableButton {...action} />
            ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('home.settings')}
              onPress={() => router.push('/settings')}
              style={[styles.round, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
              <Icon name="profile" size={22} color={theme.text} />
            </Pressable>
            )}
          </View>

          <View style={desktop ? styles.columns : styles.stack}>
          <Animated.View entering={enter[0]} style={desktop && styles.colHero}>
            <Card tone="soft" style={[styles.hero, desktop && styles.fill]}>
              <View style={styles.heroTop}>
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel={t('home.changeTeam', { pet: petName(team.pet) })}
                  onPress={() => router.push('/team')}
                  style={[styles.petChip, { backgroundColor: theme.backgroundElement }]}>
                  <ThemedText style={[styles.chipText, { color: theme.brand }]}>
                    {t('home.petChip', { pet: petName(team.pet), stage: petStageName(team.pet, p.petStage, t) })}
                  </ThemedText>
                </Pressable>
                <ThemedText style={[styles.chipText, { color: theme.textSecondary }]}>{t('home.xpToNext', { xp: toNext })}</ThemedText>
              </View>
              <PetCharacter who={team.pet} stage={p.petStage} mood={trainedToday ? 'happy' : 'idle'} size={desktop ? 190 : 150} forceStatic={!focused} />
              <View style={styles.fullWidth}>
                <XpBar
                  title={t('home.level', { level: p.level })}
                  value={p.xpIntoLevel}
                  max={p.xpForNextLevel}
                  label={t('home.xpLabel', { current: p.xpIntoLevel, next: p.xpForNextLevel })}
                />
              </View>
              {p.pendingXp > 0 && (
                <Muted testID="xp-pending">
                  +{p.pendingXp} XP · {pending}
                </Muted>
              )}
              {!p.confirmed && (
                <Muted>
                  {t('home.unconfirmed')} · {pending}
                </Muted>
              )}
            </Card>
          </Animated.View>

          {desktop ? null : (
          <Animated.View entering={enter[1]} style={styles.tiles}>
            <View style={[styles.tile, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
              {thisWeek ? (
                <ProgressRing
                  size={44}
                  value={thisWeek.days}
                  max={thisWeek.targetDays}
                  label={t('home.weekRing', { days: thisWeek.days, target: thisWeek.targetDays })}
                />
              ) : null}
              <View style={styles.shrink}>
                <ThemedText style={styles.tileValue} testID="week-goal">
                  {thisWeek ? `${thisWeek.days} / ${thisWeek.targetDays}` : '–'}
                </ThemedText>
                <ThemedText style={[styles.tileLabel, { color: theme.textSecondary }]}>
                  {thisWeek ? t(thisWeek.achieved ? 'home.weekReached' : 'home.weekDays') : t('home.noGoal')}
                </ThemedText>
              </View>
            </View>
            <View style={[styles.tile, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
              <View style={[styles.tileIcon, { backgroundColor: theme.brandSoft }]}>
                <Icon name="calendar" size={22} color={theme.brand} />
              </View>
              <View style={styles.shrink}>
                {/* Number large, unit small: "semanas" must wrap whole, never split, in a 390 pt two-tile row. */}
                <ThemedText style={styles.tileValue} testID="streak" accessibilityLabel={t('home.streakWeeks', { count: streak })}>
                  {streak}
                  <ThemedText style={styles.tileUnit}> {t('home.streakUnit', { count: streak })}</ThemedText>
                </ThemedText>
                <ThemedText style={[styles.tileLabel, { color: theme.textSecondary }]}>{t('home.streakLabel')}</ThemedText>
              </View>
            </View>
          </Animated.View>
          )}

          <Animated.View entering={enter[2]} style={desktop && styles.col}>
            <Card style={desktop && styles.fill}>
              {active ? (
                <>
                  <ThemedText style={[typography.caption, { color: theme.brand }]} accessibilityRole="header">
                    {t('home.inProgress')}
                  </ThemedText>
                  <ThemedText style={styles.routineName}>{active.name}</ThemedText>
                  {actionButton}
                </>
              ) : routine && planned ? (
                <>
                  <View style={styles.todayTop}>
                    <View style={styles.flex}>
                      <ThemedText style={[typography.caption, { color: theme.brand }]} accessibilityRole="header">
                        {t('home.todayPlanned')}
                      </ThemedText>
                      <ThemedText style={styles.routineName}>{routine.name}</ThemedText>
                      <ThemedText type="small" themeColor="textSecondary">
                        {t('home.routineMeta', { exercises: routine.exercises.length, minutes: routineMinutes(routine) })}
                      </ThemedText>
                    </View>
                    <Pressable accessibilityRole="link" onPress={() => router.push('/workouts')} style={styles.change}>
                      <ThemedText type="smallBold" style={{ color: theme.brand }}>
                        {t('home.change')}
                      </ThemedText>
                    </Pressable>
                  </View>
                  {desktop ? (
                    <View style={styles.todayList}>
                      {routine.exercises.slice(0, 5).map((e) => (
                        <View key={e.id} style={styles.todayLine}>
                          <ThemedText style={[styles.todayText, styles.col]} numberOfLines={1}>
                            {e.exerciseName}
                          </ThemedText>
                          <ThemedText themeColor="textSecondary" style={[styles.todayText, styles.nums]}>
                            {plannedLine(e.sets, t)}
                          </ThemedText>
                        </View>
                      ))}
                    </View>
                  ) : null}
                  {actionButton}
                </>
              ) : (
                <>
                  <ThemedText style={[typography.caption, { color: theme.brand }]} accessibilityRole="header">
                    {t('home.today')}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {t(planned ? 'home.restDay' : 'home.noProgram')}
                  </ThemedText>
                  {actionButton}
                </>
              )}
              {desktop ? <View style={styles.fill} /> : null}
              <View style={styles.coachRow}>
                <CoachCharacter who={team.coach} size={desktop ? 64 : 56} forceStatic={!focused} />
                <ThemedText type="small" style={[styles.bubble, { backgroundColor: theme.backgroundSelected }]} testID="coach-tip">
                  {t(tip)}
                </ThemedText>
              </View>
            </Card>
          </Animated.View>

          {desktop ? (
            <Animated.View entering={enter[1]} style={styles.col}>
              <Card style={styles.fill}>
                <ThemedText style={[typography.caption, { color: theme.brand }]} accessibilityRole="header">
                  {t('home.thisWeek')}
                </ThemedText>
                <View style={styles.weekTop}>
                  {thisWeek ? (
                    <ProgressRing
                      size={64}
                      value={thisWeek.days}
                      max={thisWeek.targetDays}
                      label={t('home.weekRing', { days: thisWeek.days, target: thisWeek.targetDays })}
                    />
                  ) : null}
                  <View style={styles.shrink}>
                    <ThemedText style={styles.weekValue} testID="week-goal">
                      {thisWeek ? `${thisWeek.days} / ${thisWeek.targetDays}` : '–'}
                    </ThemedText>
                    <ThemedText style={[styles.tileLabel, { color: theme.textSecondary }]}>
                      {thisWeek ? t(thisWeek.achieved ? 'home.weekReached' : 'home.weekTrained') : t('home.noGoal')}
                    </ThemedText>
                  </View>
                </View>
                <View style={styles.days} accessible accessibilityLabel={t('home.weekDaysLabel', { count: trainedDays.size })}>
                  {Array.from({ length: 7 }, (_, i) => {
                    const date = addDays(monday, i);
                    const done = trainedDays.has(date);
                    return (
                      <View key={date} style={styles.day}>
                        <ThemedText style={[styles.dayLetter, { color: theme.textSecondary }]}>{weekdayLetter(date, locale)}</ThemedText>
                        <View
                          style={[
                            styles.dayBox,
                            { backgroundColor: done ? theme.brand : theme.backgroundSelected },
                            date === today && { borderWidth: 2.5, borderColor: theme.warm },
                          ]}
                        />
                      </View>
                    );
                  })}
                </View>
                <ThemedText style={[styles.tileLabel, { color: theme.textSecondary }]} testID="streak">
                  {streak ? t('home.streakLine', { count: streak }) : t('home.streakStart')}
                </ThemedText>
              </Card>
            </Animated.View>
          ) : null}
          </View>

          {desktop && recent.length ? (
            <Animated.View entering={enter[3]} style={styles.stack}>
              <View style={styles.recentHead}>
                <ThemedText style={styles.recentTitle} accessibilityRole="header">
                  {t('home.recent')}
                </ThemedText>
                <Pressable accessibilityRole="link" onPress={() => router.push('/community')} style={styles.change}>
                  <ThemedText type="smallBold" style={{ color: theme.brand }}>
                    {t('home.seeHistory')}
                  </ThemedText>
                </Pressable>
              </View>
              <View style={styles.columns}>
                {recent.map((s) => {
                  const stats = sessionStats(s);
                  const date = sessionLocalDate(s);
                  return (
                    <Pressable
                      key={s.id}
                      accessibilityRole="link"
                      onPress={() => router.push({ pathname: '/training/history/[id]', params: { id: s.id } })}
                      style={({ pressed }) => [styles.col, styles.recentCard, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && styles.pressed]}>
                      <ThemedText style={[styles.tileLabel, { color: theme.textSecondary }]}>{date ? postDay(date, today, locale) : ''}</ThemedText>
                      <ThemedText style={styles.recentName}>{s.name}</ThemedText>
                      <ThemedText style={[styles.tileLabel, styles.nums, { color: theme.textSecondary }]}>
                        {t('home.recentMeta', { minutes: Math.max(1, Math.round(stats.durationMs / 60_000)), volume: formatVolume(stats.volumeGramReps, unit), sets: stats.sets })}
                      </ThemedText>
                    </Pressable>
                  );
                })}
                {Array.from({ length: 3 - recent.length }, (_, i) => (
                  <View key={i} style={styles.col} />
                ))}
              </View>
            </Animated.View>
          ) : null}

          {__DEV__ && <ListRow title={t('home.devVerify')} onPress={() => router.push('/dev/verify')} />}
        </ScrollView>
      </SafeAreaView>
      {/* Confirmed celebrations missed on the summary (offline finish) play here; reuses Home's history read. */}
      <CelebrationOverlay sessions={sessions} />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  shrink: { flexShrink: 1, minWidth: 0 },
  fullWidth: { alignSelf: 'stretch' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  greeting: { fontFamily: 'Nunito_900Black', fontSize: 28, lineHeight: 34 },
  round: { width: 44, height: 44, borderRadius: 22, borderWidth, alignItems: 'center', justifyContent: 'center' },
  hero: { alignItems: 'center', gap: 10, paddingTop: 16, paddingHorizontal: 18, paddingBottom: 18, borderRadius: radii.lg },
  heroTop: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', alignSelf: 'stretch', gap: 8 },
  // flexShrink + maxWidth: at 200 % text the chip wraps its words and keeps "Cambiar" inside the card.
  petChip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: radii.pill, marginVertical: -6, flexShrink: 1, maxWidth: '100%' },
  chipText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 13, lineHeight: 18 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  // 48 px art and 12 px padding leave room for "semanas" on one line in a 390 pt two-column row.
  tile: { flexGrow: 1, flexBasis: 150, flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 20, borderWidth },
  tileIcon: { width: 40, height: 40, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  tileValue: { fontFamily: 'Nunito_900Black', fontSize: 20, lineHeight: 26, fontVariant: ['tabular-nums'] },
  tileLabel: { fontFamily: 'Nunito_700Bold', fontSize: 13, lineHeight: 18 },
  tileUnit: { fontFamily: 'Nunito_800ExtraBold', fontSize: 15, lineHeight: 26 },
  todayTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  routineName: { fontFamily: 'Nunito_900Black', fontSize: 22, lineHeight: 28 },
  change: { minHeight: 44, justifyContent: 'center', paddingLeft: 8 },
  // The tip claims a 160 px base: beside the coach at 390 px, on its own line under the coach at 200 % text.
  coachRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  bubble: { flexGrow: 1, flexShrink: 1, flexBasis: 160, minWidth: 0, paddingVertical: 10, paddingHorizontal: 12, borderRadius: radii.md, borderTopLeftRadius: 4 },
  // Room for the floating ActiveSessionBar above the tab bar.
  content: { paddingHorizontal: spacing.screenPhone, paddingTop: 24, gap: 14, paddingBottom: 120 },
  contentDesktop: { paddingHorizontal: spacing.screenDesktop, paddingTop: 36, gap: 24, paddingBottom: 120 },
  stack: { gap: 14 },
  columns: { flexDirection: 'row', alignItems: 'stretch', gap: 20 },
  colHero: { flex: 1.15, minWidth: 0 },
  col: { flex: 1, minWidth: 0 },
  fill: { flex: 1 },
  nums: { fontVariant: ['tabular-nums'] },
  todayList: { gap: 6 },
  todayLine: { flexDirection: 'row', gap: 8 },
  todayText: { fontFamily: 'Nunito_700Bold', fontSize: 14, lineHeight: 20 },
  weekTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  weekValue: { fontFamily: 'Nunito_900Black', fontSize: 30, lineHeight: 36, fontVariant: ['tabular-nums'] },
  days: { flexDirection: 'row', gap: 6 },
  day: { flex: 1, alignItems: 'center', gap: 6 },
  dayLetter: { fontFamily: 'Nunito_800ExtraBold', fontSize: 13, lineHeight: 18 },
  dayBox: { width: 34, height: 34, borderRadius: 10 },
  recentHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  recentTitle: { fontFamily: 'Nunito_900Black', fontSize: 20, lineHeight: 26 },
  recentCard: { gap: 6, paddingVertical: 18, paddingHorizontal: 20, borderRadius: 24, borderWidth },
  recentName: { fontFamily: 'Nunito_900Black', fontSize: 18, lineHeight: 24 },
  pressed: { opacity: 0.85 },
});

/** "4 × 6–8" from planned sets (count × target reps range), or "3 series" without targets. */
function plannedLine(sets: readonly { targetReps: number | null }[], t: Translate): string {
  const reps = sets.map((x) => x.targetReps).filter((r): r is number => r !== null);
  if (!reps.length) return t('common.sets', { count: sets.length });
  const lo = Math.min(...reps);
  const hi = Math.max(...reps);
  return `${sets.length} × ${lo === hi ? lo : `${lo}–${hi}`}`;
}

/** Narrow weekday for a YYYY-MM-DD date: "L M X J V S D" in Spanish, "M T W T F S S" in English. */
function weekdayLetter(date: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, { weekday: 'narrow', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`)).toUpperCase();
}
