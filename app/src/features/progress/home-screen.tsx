import { router, useIsFocused } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CoachCharacter, PetCharacter } from '@/components/characters/characters';
import { Card, ListRow, PressableButton, ProgressRing, XpBar } from '@/components/ui';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useLocalQuery } from '@/db/repositories-context';
import { useT } from '@/i18n';
import { useEntering } from '@/design/motion';
import { useAccount } from '@/features/account/account-provider';
import { CelebrationOverlay } from '@/features/gamification/celebration-overlay';
import { openLogger, useStartSession } from '@/features/workouts/start-session';
import { useTeam } from '@/features/account/team';

import { weeklyConsistency } from './calc/consistency';
import { isoWeekday, weekStart } from './calc/dates';
import { Muted } from './ui';
import { useProgressData } from './use-progress-data';

export function HomeScreen() {
  const t = useT();
  const team = useTeam();
  const { state } = useAccount();
  const name = state.kind === 'ready' ? state.account.profile.displayName : null;
  const { sessions, goals, progression: p, today } = useProgressData();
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
  const week = useMemo(() => weeklyConsistency(sessions, goals, today)[0], [sessions, goals, today]);
  const thisWeek = week && week.weekStart === weekStart(today) ? week : null;
  const trainedToday = useMemo(() => sessions.some((s) => s.localDate === today), [sessions, today]);
  const enter = [useEntering('card', 0), useEntering('card', 60), useEntering('card', 120), useEntering('card', 180)];
  const pending = t('common.pending');
  const routine = planned?.routine ?? null;
  const tip = active ? 'home.coachTip.active' : routine ? 'home.coachTip.planned' : planned ? 'home.coachTip.rest' : 'home.coachTip.idle';

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['top', 'left', 'right']}>
        <ScrollView contentContainerStyle={styles.content}>
          <ThemedText type="subtitle" accessibilityRole="header" numberOfLines={2} ellipsizeMode="tail">
            {name ? t('home.greeting', { name }) : t('tabs.home')}
          </ThemedText>

          <Animated.View entering={enter[0]} style={styles.hero}>
            <PetCharacter who={team.pet} stage={p.petStage} mood={trainedToday ? 'happy' : 'idle'} size={180} forceStatic={!focused} />
            <ThemedText type="smallBold" testID="level">
              {t('home.level', { level: p.level })}
            </ThemedText>
            <View style={styles.fullWidth}>
              <XpBar
                value={p.xpIntoLevel}
                max={p.xpForNextLevel}
                label={t('home.xpLabel', { current: p.xpIntoLevel, next: p.xpForNextLevel })}
              />
            </View>
            <Muted>
              {t('home.xpProgress', { current: p.xpIntoLevel, next: p.xpForNextLevel, nextLevel: p.level + 1, total: p.totalXp })}
            </Muted>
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
          </Animated.View>

          <Animated.View entering={enter[1]}>
            <Card>
              <ThemedText type="smallBold" accessibilityRole="header">
                {t('home.thisWeek')}
              </ThemedText>
              {thisWeek ? (
                <View style={styles.weekRow}>
                  <ProgressRing
                    value={thisWeek.days}
                    max={thisWeek.targetDays}
                    label={t('home.weekRing', { days: thisWeek.days, target: thisWeek.targetDays })}>
                    <ThemedText type="smallBold">
                      {thisWeek.days}/{thisWeek.targetDays}
                    </ThemedText>
                  </ProgressRing>
                  <View style={styles.flex}>
                    <Muted testID="week-goal">
                      {t(thisWeek.achieved ? 'home.weekGoalReached' : 'home.weekGoal', { days: thisWeek.days, target: thisWeek.targetDays })}
                    </Muted>
                  </View>
                </View>
              ) : (
                <Muted>{t('home.noGoal')}</Muted>
              )}
            </Card>
          </Animated.View>

          <Animated.View entering={enter[2]}>
            <Card>
              <ThemedText type="smallBold" accessibilityRole="header">
                {t('home.today')}
              </ThemedText>
              {active ? (
                <PressableButton size="lg" label={t('home.resume', { name: active.name })} onPress={() => openLogger(active.id)} testID="resume-session" />
              ) : (
                <>
                  {routine && planned ? (
                    <>
                      <ThemedText type="default">{routine.name}</ThemedText>
                      <Muted>{t('home.plannedIn', { program: planned.program.name })}</Muted>
                      <PressableButton size="lg" label={t('home.startPlanned')} onPress={() => start(routine.id)} testID="start-planned" />
                    </>
                  ) : (
                    <Muted>{t(planned ? 'home.restDay' : 'home.noProgram')}</Muted>
                  )}
                  <PressableButton variant="secondary" label={t('home.startEmpty')} onPress={() => start()} testID="start-empty" />
                </>
              )}
              <View style={styles.coachRow}>
                <CoachCharacter who={team.coach} size={64} forceStatic={!focused} />
                <View style={styles.flex}>
                  <ThemedText type="small" themeColor="textSecondary" testID="coach-tip">
                    {t(tip)}
                  </ThemedText>
                </View>
              </View>
            </Card>
          </Animated.View>

          <Animated.View entering={enter[3]}>
            <ListRow title={t('home.achievements')} onPress={() => router.push('/insights/achievements')} />
            <ListRow title={t('home.settings')} onPress={() => router.push('/settings')} />
            {__DEV__ && <ListRow title={t('home.devVerify')} onPress={() => router.push('/dev/verify')} />}
          </Animated.View>
        </ScrollView>
      </SafeAreaView>
      {/* Confirmed celebrations missed on the summary (offline finish) play here; reuses Home's history read. */}
      <CelebrationOverlay sessions={sessions} />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  fullWidth: { alignSelf: 'stretch' },
  hero: { alignItems: 'center', gap: Spacing.two },
  weekRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  coachRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  // Room for the floating ActiveSessionBar above the tab bar.
  content: { padding: Spacing.four, gap: Spacing.three, paddingBottom: Spacing.six * 2 },
});
