import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FormMessage, TextField } from '@/components/form';
import { PressableButton, StatTile } from '@/components/ui';
import { Card, Screen, SectionTitle } from '@/components/ui/layout';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useLocalQuery, useRepositories } from '@/db/repositories-context';
import type { SessionDoc } from '@/domain/contracts';
import { SummaryRewards } from '@/features/progress/summary-rewards';
import { formatVolume, formatVolumeValue, formatWeight, volumeUnit, type WeightUnit } from '@/domain/units';
import { useT, type Translate } from '@/i18n';

import { errorMessage, formatClock, sessionStats, SyncBadge, useWeightUnit } from './common';

export function setText(s: SessionDoc['exercises'][number]['sets'][number], unit: WeightUnit, t: Translate) {
  const reps = t('logger.targetReps', { reps: s.reps ?? 0 });
  if (s.loadMode === 'bodyweight' || s.loadGrams === null) return reps;
  return `${reps} × ${formatWeight(s.loadGrams, unit)}${s.loadMode === 'assisted' ? ` ${t('logger.assist')}` : ''}`;
}

/** Completed exercises/sets, duration and volume (history detail). */
export function SessionStats({ session, unit }: { session: SessionDoc; unit: WeightUnit }) {
  const stats = sessionStats(session);
  return (
    <>
      <Card>
        <ThemedText>
          {stats.exercises} {stats.exercises === 1 ? 'exercise' : 'exercises'} · {stats.sets} {stats.sets === 1 ? 'set' : 'sets'}
        </ThemedText>
        <ThemedText>Duration {formatClock(stats.durationMs)}</ThemedText>
        <ThemedText>Volume {formatVolume(stats.volumeGramReps, unit)}</ThemedText>
      </Card>
      <CompletedExercises session={session} unit={unit} />
      {session.notes ? <ThemedText themeColor="textSecondary">{session.notes}</ThemedText> : null}
    </>
  );
}

/** Each exercise with completed sets and those sets (exercise names stay as stored, wrapping in full). */
export function CompletedExercises({ session, unit }: { session: SessionDoc; unit: WeightUnit }) {
  const t = useT();
  return (
    <>
      {session.exercises
        .filter((e) => e.sets.some((s) => s.completed))
        .map((e) => (
          <Card key={e.id}>
            <SectionTitle>{e.exerciseName}</SectionTitle>
            {e.sets
              .filter((s) => s.completed)
              .map((s, i) => (
                <ThemedText key={s.id} type="small">
                  {t('summary.setLine', { n: i + 1, text: setText(s, unit, t) })}
                </ThemedText>
              ))}
            {e.notes ? (
              <ThemedText type="small" themeColor="textSecondary">
                {e.notes}
              </ThemedText>
            ) : null}
          </Card>
        ))}
    </>
  );
}

export function publishHref(sessionId: string) {
  return { pathname: '/social/publish/[sessionId]', params: { sessionId } } as const;
}

/**
 * Post-finish summary (SESSION-04): totals, XP counting up, new PRs, celebrating characters, then actions.
 * Confirmed celebrations open over it (mounted in SummaryRewards). Publishing is offered, never automatic.
 */
export function SummaryScreen({ sessionId }: { sessionId: string }) {
  const t = useT();
  const repos = useRepositories();
  const unit = useWeightUnit();
  const session = useLocalQuery((r) => r.sessions.get(sessionId), [sessionId]);
  const [routineName, setRoutineName] = useState(session?.name ?? '');
  const [message, setMessage] = useState<{ text: string; tone: 'error' | 'info' } | null>(null);
  const done = () => router.navigate('/');

  if (!session) {
    return (
      <Screen>
        <ThemedText>{t('summary.gone')}</ThemedText>
        <PressableButton label={t('summary.done')} onPress={done} />
      </Screen>
    );
  }

  function saveRoutine() {
    const name = routineName.trim();
    if (!name) return setMessage({ text: t('summary.enterRoutineName'), tone: 'error' });
    try {
      repos.routines.createFromSession(sessionId, name);
      setMessage({ text: t('summary.savedRoutine', { name }), tone: 'info' });
    } catch (e) {
      setMessage({ text: errorMessage(e), tone: 'error' });
    }
  }

  const stats = sessionStats(session);
  return (
    <Screen>
      <ThemedText type="subtitle" accessibilityRole="header" testID="summary-title">
        {session.name}
      </ThemedText>
      <SyncBadge meta={session} />
      <View style={styles.tiles}>
        <StatTile label={t('summary.duration')} value={formatClock(stats.durationMs)} />
        {/* Unit on its own line: "855 kg·reps" broke mid-word ("kg·re / ps") in a 390 px tile. */}
        <StatTile label={t('summary.volume')} value={formatVolumeValue(stats.volumeGramReps, unit)} unit={volumeUnit(unit)} />
        <StatTile label={t('summary.sets')} value={String(stats.sets)} />
      </View>
      <ThemedText type="smallBold" accessibilityRole="header">
        {t('summary.exercises')}
      </ThemedText>
      <CompletedExercises session={session} unit={unit} />
      <SummaryRewards sessionId={sessionId} />

      <PressableButton size="lg" label={t('summary.done')} onPress={done} testID="summary-done" />
      <TextField label={t('summary.routineName')} value={routineName} onChangeText={setRoutineName} maxLength={100} />
      <PressableButton label={t('summary.saveRoutine')} variant="secondary" onPress={saveRoutine} />
      <FormMessage text={message?.text} tone={message?.tone} />
      <PressableButton
        label={t('summary.edit')}
        variant="secondary"
        onPress={() => router.push({ pathname: '/training/history/[id]', params: { id: sessionId } })}
      />
      <PressableButton label={t('summary.publish')} variant="secondary" onPress={() => router.push(publishHref(sessionId))} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
});
