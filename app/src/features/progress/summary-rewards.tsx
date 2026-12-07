import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { CoachCharacter, PetCharacter } from '@/components/characters/characters';
import { useTeam } from '@/features/account/team';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { formatWeight, type WeightUnit } from '@/domain/units';
import { useEntering } from '@/design/motion';
import { useCountUp } from '@/design/use-count-up';
import { CelebrationOverlay } from '@/features/gamification/celebration-overlay';
import { rules } from '@/features/gamification/rules';
import { useT } from '@/i18n';

import { isQualifyingSession } from './calc/history';
import { detectNewPrs, type NewPr } from './calc/records';
import { Muted } from './ui';
import { useProgressData } from './use-progress-data';

/**
 * Rewards block for the workout summary screen: completion XP counting up (pending until the server awards
 * it), new PRs against ALL local history (pending while the session itself is unsynced), the celebrating pet
 * and proud coach, and the confirmed-celebration overlay sharing this one full-history read. PR detection runs
 * only here, never on set completion. SESSION-04, GAME-01.
 */
export function SummaryRewards({ sessionId }: { sessionId: string }) {
  const t = useT();
  const { sessions, summary, unit, progression } = useProgressData();
  const xp = useCountUp(rules.sessionCompletionXp);
  const session = sessions.find((s) => s.id === sessionId);
  const prs = detectNewPrs(sessions, sessionId);
  if (!session) return null;

  const pending = t('common.pending');
  const qualifies = isQualifyingSession(session);
  const confirmed = summary?.awardedSessionIds.includes(sessionId) ?? false;

  return (
    <View accessibilityLabel={t('summary.rewards')} testID="summary-rewards" style={styles.block}>
      {qualifies ? (
        <ThemedText type="heading" testID="summary-xp" accessibilityLabel={`+${rules.sessionCompletionXp} XP${confirmed ? '' : ` · ${pending}`}`}>
          +{xp} XP{confirmed ? '' : ` · ${pending}`}
        </ThemedText>
      ) : (
        <Muted>{t('summary.noXp')}</Muted>
      )}
      {prs.map((p) => (
        <PrLine key={`${p.exerciseKey}|${p.kind}|${p.loadGrams}`} pr={p} unit={unit} pendingLabel={session.pendingOps > 0 ? pending : null} />
      ))}
      <SummaryCharacters petStage={progression.petStage} />
      <CelebrationOverlay sessions={sessions} />
    </View>
  );
}

/** Celebrating pet and proud coach; the pet's celebrate trigger fires once after mount (design: summary = pet celebrate). */
function SummaryCharacters({ petStage }: { petStage: number }) {
  const team = useTeam();
  const [celebrateSignal, setCelebrateSignal] = useState(0);
  // Intentional: the signal must increment after mount so the wrapper treats it as a fresh celebration.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setCelebrateSignal(1), []);
  return (
    <View style={styles.characters}>
      <PetCharacter who={team.pet} stage={petStage} mood="celebrating" size={120} celebrateSignal={celebrateSignal} />
      <CoachCharacter who={team.coach} mood="proud" size={96} />
    </View>
  );
}

function PrLine({ pr, unit, pendingLabel }: { pr: NewPr; unit: WeightUnit; pendingLabel: string | null }) {
  const t = useT();
  const pop = useEntering('pop');
  const value = pr.loadGrams !== null ? `${formatWeight(pr.loadGrams, unit)} × ${pr.reps}` : t('summary.repsValue', { reps: pr.reps });
  return (
    <Animated.View entering={pop}>
      <ThemedText type="smallBold" testID="summary-pr">
        {t(pr.kind === 'weight' ? 'summary.weightPr' : 'summary.repPr', { exercise: pr.exerciseName, value })}
        {pendingLabel ? ` · ${pendingLabel}` : ''}
      </ThemedText>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.two },
  characters: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: Spacing.three, flexWrap: 'wrap' },
});
