import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FormMessage } from '@/components/form';
import { OverflowMenu, PressableButton, StatTile } from '@/components/ui';
import { Card, Screen, SectionTitle } from '@/components/ui/layout';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useLocalQuery, useRepositories } from '@/db/repositories-context';
import type { SessionDoc } from '@/domain/contracts';
import { borderWidth } from '@/design/tokens';
import { useAccount } from '@/features/account/account-provider';
import { SummaryCharacters, SummaryRewards } from '@/features/progress/summary-rewards';
import { formatVolume, formatVolumeValue, formatWeight, volumeUnit, type WeightUnit } from '@/domain/units';
import { useIsDesktop } from '@/hooks/use-desktop';
import { useTheme } from '@/hooks/use-theme';
import { exerciseLine } from '@/features/community/session-post-card';
import { previewSnapshot } from '@/features/community/snapshot';
import { useLocale, useT, type Translate } from '@/i18n';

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
 * Post-finish summary (SESSION-04): celebrating characters, totals, the month with the week streak, XP and new PRs
 * (provisional until confirmed), then "Done". Other actions live in the ⋯ menu. Confirmed celebrations open over
 * it (mounted in SummaryRewards). Publishing is offered, never automatic.
 */
export function SummaryScreen({ sessionId }: { sessionId: string }) {
  const t = useT();
  const locale = useLocale();
  const theme = useTheme();
  const repos = useRepositories();
  const unit = useWeightUnit();
  const desktop = useIsDesktop();
  const { state } = useAccount();
  const session = useLocalQuery((r) => r.sessions.get(sessionId), [sessionId]);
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
    const name = session!.name.trim();
    try {
      repos.routines.createFromSession(sessionId, name);
      setMessage({ text: t('summary.savedRoutine', { name }), tone: 'info' });
    } catch (e) {
      setMessage({ text: errorMessage(e), tone: 'error' });
    }
  }

  const stats = sessionStats(session);
  const name = state.kind === 'ready' ? state.account.profile.displayName : '';
  const date = session.completedAt
    ? new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'short', timeZone: session.timezone }).format(new Date(session.completedAt)).replace(',', '').replace('.', '')
    : null;
  const tiles = (
    <View style={styles.tiles}>
      <StatTile label={t('summary.duration')} value={String(Math.max(1, Math.round(stats.durationMs / 60_000)))} unit={t('summary.minutes')} />
      <StatTile label={t('summary.volume')} value={formatVolumeValue(stats.volumeGramReps, unit)} unit={volumeUnit(unit)} unitBelow />
      <StatTile label={t('summary.sets')} value={String(stats.sets)} />
    </View>
  );
  const doneButton = <PressableButton size="lg" label={t('summary.done')} onPress={done} testID="summary-done" />;
  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
        <ScrollView contentContainerStyle={desktop ? styles.contentDesktop : styles.content}>
          <View style={styles.header}>
            <SummaryCharacters large={desktop} />
            <View style={styles.headerText}>
              <ThemedText accessibilityRole="header" testID="summary-title" style={[styles.title, desktop && styles.titleDesktop]}>
                {name ? t('summary.greeting', { name }) : t('summary.greetingNoName')}
              </ThemedText>
              <ThemedText themeColor="textSecondary" style={styles.subtitle}>
                {[session.name, date].filter(Boolean).join(' · ')}
              </ThemedText>
            </View>
            <OverflowMenu
              accessibilityLabel={t('summary.more')}
              items={[
                { label: t('summary.saveRoutine'), onPress: saveRoutine },
                { label: t('summary.edit'), onPress: () => router.push({ pathname: '/training/history/[id]', params: { id: sessionId } }) },
                { label: t('summary.history'), onPress: () => router.push('/training/history') },
                { label: t('summary.publish'), onPress: () => router.push(publishHref(sessionId)) },
              ]}
            />
          </View>
          <SyncBadge meta={session} />
          <FormMessage text={message?.text} tone={message?.tone} />
          {desktop ? (
            <SummaryRewards
              sessionId={sessionId}
              lead={tiles}
              after={
                <View style={[styles.lines, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
                  {previewSnapshot(session).exercises.map((e, i) => (
                    <View key={i} style={[styles.line, i > 0 && { borderTopWidth: borderWidth, borderTopColor: theme.backgroundSelected }]}>
                      <ThemedText style={[styles.lineText, styles.flexShrink]}>{e.exerciseName}</ThemedText>
                      <ThemedText themeColor="textSecondary" style={[styles.lineText, styles.nums]}>
                        {exerciseLine(e, unit)}
                      </ThemedText>
                    </View>
                  ))}
                </View>
              }
              aside={doneButton}
            />
          ) : (
            <>
              {tiles}
              <SummaryRewards sessionId={sessionId} />
            </>
          )}
        </ScrollView>
        {desktop ? null : <View style={[styles.footer, { backgroundColor: theme.background, borderTopColor: theme.border }]}>{doneButton}</View>}
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { gap: 12, padding: 20, paddingTop: 14, width: '100%', maxWidth: 720, alignSelf: 'center' },
  // The title claims a 110 px base: beside the characters at 390 px, under them at 200 % text (never one letter wide).
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  headerText: { flexGrow: 1, flexShrink: 1, flexBasis: 110, minWidth: 0, gap: 2 },
  title: { fontFamily: 'Nunito_900Black', fontSize: 22, lineHeight: 27 },
  subtitle: { fontFamily: 'Nunito_700Bold', fontSize: 14, lineHeight: 20 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  contentDesktop: { gap: 20, paddingHorizontal: 44, paddingTop: 32, paddingBottom: 40, width: '100%', maxWidth: 1112, alignSelf: 'center' },
  titleDesktop: { fontSize: 34, lineHeight: 42 },
  flexShrink: { flex: 1, minWidth: 0 },
  lines: { paddingHorizontal: 16, paddingVertical: 4, borderRadius: 20, borderWidth },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  lineText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 14, lineHeight: 20 },
  nums: { fontVariant: ['tabular-nums'] },
  footer: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 14, borderTopWidth: borderWidth },
});
