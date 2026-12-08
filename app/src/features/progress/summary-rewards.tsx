import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { CoachCharacter, PetCharacter } from '@/components/characters/characters';
import { useTeam } from '@/features/account/team';
import { ThemedText } from '@/components/themed-text';
import { Icon, type IconName } from '@/components/ui';
import { useLocalQuery } from '@/db/repositories-context';
import { formatWeight, type WeightUnit } from '@/domain/units';
import { useEntering } from '@/design/motion';
import { useCountUp } from '@/design/use-count-up';
import { CelebrationOverlay } from '@/features/gamification/celebration-overlay';
import { petStageForLevel, rules } from '@/features/gamification/rules';
import { borderWidth, radii } from '@/design/tokens';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';

import { weeklyConsistency, weekStreak } from './calc/consistency';
import { isQualifyingSession, sessionLocalDate } from './calc/history';
import { detectNewPrs, type NewPr } from './calc/records';
import { Muted } from './ui';
import { MonthCalendarLines } from './month-calendar';
import { useProgressData } from './use-progress-data';

/**
 * Rewards block for the workout summary screen: the month calendar with the week streak, completion XP counting
 * up (provisional until the server awards it), new PRs against ALL local history (provisional while the session
 * itself is unsynced), and the confirmed-celebration overlay sharing this one full-history read. PR detection
 * runs only here, never on set completion. SESSION-04, GAME-01.
 */
export function SummaryRewards({
  sessionId,
  lead,
  after,
  aside,
}: {
  sessionId: string;
  /** Desktop (HANDOFF WebResumen): given, the block splits in two columns; `lead` and `after` go around the rewards on the left. */
  lead?: ReactNode;
  after?: ReactNode;
  /** Under the calendar on the right, e.g. the "Listo" button. */
  aside?: ReactNode;
}) {
  const t = useT();
  const theme = useTheme();
  const { sessions, summary, unit, goals, today } = useProgressData();
  const xp = useCountUp(rules.sessionCompletionXp);
  const session = sessions.find((s) => s.id === sessionId);
  const prs = detectNewPrs(sessions, sessionId);
  const weeks = useMemo(() => weeklyConsistency(sessions, goals, today), [sessions, goals, today]);
  const trained = useMemo(() => new Set(sessions.filter(isQualifyingSession).map(sessionLocalDate).filter((d): d is string => !!d)), [sessions]);
  if (!session) return null;

  const confirming = t('summary.confirming');
  const qualifies = isQualifyingSession(session);
  const confirmed = summary?.awardedSessionIds.includes(sessionId) ?? false;
  const week = weeks[0];
  const streak = weekStreak(weeks);

  const calendar = (
      <View style={[styles.calendar, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
        <MonthCalendarLines
          date={sessionLocalDate(session) ?? today}
          today={today}
          trained={trained}
          achievedWeeks={new Set(weeks.filter((w) => w.achieved).map((w) => w.weekStart))}
          subtitle={week ? t(week.achieved ? 'summary.weekDone' : 'summary.weekSoFar', { days: week.days, target: week.targetDays }) : undefined}
          badge={
            streak > 0 ? <ThemedText style={[styles.streak, { backgroundColor: theme.brandSoft, color: theme.brand }]}>{t('summary.streak', { count: streak })}</ThemedText> : null
          }
        />
      </View>
  );
  const rewards = (
    <>
      {qualifies ? (
        <RewardRow
          icon="star"
          testID="summary-xp"
          title={`+${xp} XP`}
          accessibilityTitle={`+${rules.sessionCompletionXp} XP`}
          detail={confirmed ? t('summary.confirmed') : confirming}
        />
      ) : (
        <Muted>{t('summary.noXp')}</Muted>
      )}
      {prs.map((p) => (
        <PrLine key={`${p.exerciseKey}|${p.kind}|${p.loadGrams}`} pr={p} unit={unit} pendingLabel={session.pendingOps > 0 ? confirming : null} />
      ))}
    </>
  );

  if (lead !== undefined)
    return (
      <View accessibilityLabel={t('summary.rewards')} testID="summary-rewards" style={styles.split}>
        <View style={[styles.block, styles.left]}>
          {lead}
          {rewards}
          {after}
        </View>
        <View style={[styles.block, styles.right]}>
          {calendar}
          {aside}
        </View>
        <CelebrationOverlay sessions={sessions} />
      </View>
    );
  return (
    <View accessibilityLabel={t('summary.rewards')} testID="summary-rewards" style={styles.block}>
      {calendar}
      {rewards}
      <CelebrationOverlay sessions={sessions} />
    </View>
  );
}

/** Celebrating pet and proud coach; the pet's celebrate trigger fires once after mount (design: summary = pet celebrate). */
export function SummaryCharacters({ large = false }: { large?: boolean }) {
  const team = useTeam();
  const level = useLocalQuery((r) => r.rewardCache.get(), [])?.level ?? 1;
  const [celebrateSignal, setCelebrateSignal] = useState(0);
  // Intentional: the signal must increment after mount so the wrapper treats it as a fresh celebration.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setCelebrateSignal(1), []);
  return (
    <View style={styles.characters}>
      <PetCharacter who={team.pet} stage={petStageForLevel(level)} mood="celebrating" size={large ? 130 : 84} celebrateSignal={celebrateSignal} />
      <View style={styles.coach}>
        <CoachCharacter who={team.coach} mood="proud" size={large ? 118 : 76} />
      </View>
    </View>
  );
}

function RewardRow({ icon, title, accessibilityTitle, detail, testID }: { icon: IconName; title: string; accessibilityTitle?: string; detail: string; testID?: string }) {
  const theme = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${accessibilityTitle ?? title} · ${detail}`}
      testID={testID}
      style={[styles.reward, { backgroundColor: theme.warmSoft, borderColor: theme.warmBorder }]}>
      <View style={[styles.rewardIcon, { backgroundColor: theme.warm }]}>
        <Icon name={icon} size={20} strokeWidth={2.4} color={theme.onWarm} />
      </View>
      <View style={styles.rewardText}>
        <ThemedText style={styles.rewardTitle}>{title}</ThemedText>
        <ThemedText themeColor="textSecondary" style={styles.rewardDetail}>
          {detail}
        </ThemedText>
      </View>
    </View>
  );
}

function PrLine({ pr, unit, pendingLabel }: { pr: NewPr; unit: WeightUnit; pendingLabel: string | null }) {
  const t = useT();
  const pop = useEntering('pop');
  const value = pr.loadGrams !== null ? `${formatWeight(pr.loadGrams, unit)} × ${pr.reps}` : t('summary.repsValue', { reps: pr.reps });
  return (
    <Animated.View entering={pop}>
      <RewardRow
        icon="trophy"
        testID="summary-pr"
        title={t(pr.kind === 'weight' ? 'summary.weightPr' : 'summary.repPr', { exercise: pr.exerciseName, value })}
        detail={pendingLabel ?? t('summary.confirmed')}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 12 },
  split: { flexDirection: 'row', alignItems: 'flex-start', gap: 24 },
  left: { flex: 1, minWidth: 0 },
  right: { flex: 1.05, minWidth: 0 },
  characters: { flexDirection: 'row', alignItems: 'flex-end' },
  // The pair overlaps a little, as in the design, to leave the greeting room.
  coach: { marginLeft: -12 },
  calendar: { padding: 14, borderRadius: 22, borderWidth },
  streak: { fontFamily: 'Nunito_900Black', fontSize: 13, lineHeight: 18, paddingVertical: 6, paddingHorizontal: 10, borderRadius: radii.pill, overflow: 'hidden' },
  reward: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 18, borderWidth },
  rewardIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rewardText: { flex: 1, minWidth: 0 },
  rewardTitle: { fontFamily: 'Nunito_900Black', fontSize: 14, lineHeight: 20 },
  rewardDetail: { fontFamily: 'Nunito_700Bold', fontSize: 12, lineHeight: 16 },
});
