import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, TextField } from '@/components/form';
import { OverflowMenu, PressableButton } from '@/components/ui';
import { Screen } from '@/components/ui/layout';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useLocalQuery, useRepositories } from '@/db/repositories-context';
import type { PreviousResult, RestTimer } from '@/domain/repositories';
import { formatWeight, type WeightUnit } from '@/domain/units';
import { haptic } from '@/design/haptics';
import { borderWidth, radii } from '@/design/tokens';
import { useIsDesktop } from '@/hooks/use-desktop';
import { useTheme } from '@/hooks/use-theme';
import { ExercisePicker } from '@/features/catalog/catalog-screen';
import { useT, type Translate } from '@/i18n';

import { confirmDestructive, errorMessage, formatClock, SyncBadge, useNow, useWeightUnit } from './common';
import { SetHeader, SetRow } from './set-row';

const DEFAULT_REST_SECONDS = 90;

/** Notes input that commits on blur/submit only; parent keys it by the committed value. */
export function NotesField({ label, value, onCommit }: { label: string; value: string; onCommit: (text: string) => void }) {
  const [text, setText] = useState(value);
  const commit = () => text !== value && onCommit(text);
  return <TextField label={label} value={text} onChangeText={setText} onBlur={commit} onSubmitEditing={commit} multiline maxLength={2000} />;
}

/** Previous result for one set position ("60 kg × 8"), or null when there is none. */
export function previousSetText(prev: PreviousResult | null, setIndex: number, unit: WeightUnit, t: Translate): string | null {
  const s = prev?.sets[setIndex];
  if (!s) return null;
  const reps = s.reps ?? 0;
  if (s.loadMode === 'bodyweight' || s.loadGrams === null) return t('logger.targetReps', { reps });
  return `${formatWeight(s.loadGrams, unit)}${s.loadMode === 'assisted' ? ` ${t('logger.assist')}` : ''} × ${reps}`;
}

/**
 * Rest countdown from the persisted deadline: recomputed from the wall clock, so it survives restarts.
 * Owns its 1 s ticker so only this banner re-renders each second, never the set list.
 */
export function RestTimerBanner({
  timer,
  onDismiss,
  onExtend,
  panel = false,
}: {
  timer: RestTimer;
  onDismiss: () => void;
  onExtend: () => void;
  /** Desktop side panel: big countdown with the buttons below. */
  panel?: boolean;
}) {
  if (!timer) return null;
  return <RestCountdown endsAt={timer.endsAt} durationSeconds={timer.durationSeconds} onDismiss={onDismiss} onExtend={onExtend} panel={panel} />;
}

/** Elapsed workout time; isolated ticker (see RestTimerBanner). */
export function ElapsedClock({ startedAt, large = false }: { startedAt: string; large?: boolean }) {
  const t = useT();
  const text = formatClock(useNow() - Date.parse(startedAt));
  return (
    <ThemedText type="number" accessibilityLabel={t('logger.elapsed', { time: text })} style={[styles.clock, large && styles.clockLarge]}>
      {text}
    </ThemedText>
  );
}

function RestCountdown({
  endsAt,
  durationSeconds,
  onDismiss,
  onExtend,
  panel,
}: {
  endsAt: string;
  durationSeconds: number;
  onDismiss: () => void;
  onExtend: () => void;
  panel: boolean;
}) {
  const t = useT();
  const theme = useTheme();
  const remaining = Date.parse(endsAt) - useNow();
  const running = remaining > 0;
  const elapsed = durationSeconds > 0 ? Math.min(1, Math.max(0, 1 - remaining / (durationSeconds * 1000))) : 1;
  if (panel)
    return (
      <View style={[styles.panelCard, { backgroundColor: theme.brandSoft, borderColor: theme.brandSoftBorder }]}>
        <ThemedText style={[styles.panelLabel, { color: theme.brand }]}>{t('logger.restLabel')}</ThemedText>
        <ThemedText accessibilityRole="timer" style={[styles.panelBig, { color: theme.brand }]}>
          {running ? formatClock(remaining) : t('logger.restComplete')}
        </ThemedText>
        <View style={[styles.restTrack, { backgroundColor: theme.track }]}>
          <View style={[styles.restFill, { width: `${elapsed * 100}%`, backgroundColor: theme.brand }]} />
        </View>
        <View style={styles.panelRow}>
          {running ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('logger.extendRestA11y')}
              onPress={onExtend}
              style={[styles.restButton, styles.flex, { borderColor: theme.brandSoftBorder, backgroundColor: theme.backgroundElement }]}>
              <ThemedText style={styles.restButtonText}>{t('logger.extendRest')}</ThemedText>
            </Pressable>
          ) : null}
          <Pressable accessibilityRole="button" accessibilityLabel={t('logger.dismissRest')} onPress={onDismiss} style={[styles.restButton, styles.flex]}>
            <ThemedText style={[styles.restButtonText, { color: theme.brand }]}>{t('logger.skip')}</ThemedText>
          </Pressable>
        </View>
      </View>
    );
  return (
    <View style={[styles.rest, { backgroundColor: theme.brandSoft, borderColor: theme.brandSoftBorder }]}>
      <View style={styles.restBody}>
        <ThemedText accessibilityRole="timer" style={[styles.restText, { color: theme.brand }]}>
          {running ? t('logger.rest', { time: formatClock(remaining) }) : t('logger.restComplete')}
        </ThemedText>
        <View style={[styles.restTrack, { backgroundColor: theme.track }]}>
          <View style={[styles.restFill, { width: `${elapsed * 100}%`, backgroundColor: theme.brand }]} />
        </View>
      </View>
      {running ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('logger.extendRestA11y')}
          onPress={onExtend}
          style={[styles.restButton, { borderColor: theme.brandSoftBorder, backgroundColor: theme.backgroundElement }]}>
          <ThemedText style={styles.restButtonText}>{t('logger.extendRest')}</ThemedText>
        </Pressable>
      ) : null}
      <Pressable accessibilityRole="button" accessibilityLabel={t('logger.dismissRest')} onPress={onDismiss} style={styles.restButton}>
        <ThemedText style={[styles.restButtonText, { color: theme.brand }]}>{t('logger.skip')}</ThemedText>
      </Pressable>
    </View>
  );
}

/** Active workout logger (SESSION-02/03). Every change is one committed local write; nothing waits on network. */
export function LoggerScreen({ sessionId }: { sessionId: string }) {
  const t = useT();
  const theme = useTheme();
  const repos = useRepositories();
  const unit = useWeightUnit();
  const desktop = useIsDesktop();
  const [picking, setPicking] = useState(false);
  // The exercise the user is working on. Null until they touch one: then the first unfinished exercise is open.
  const [openId, setOpenId] = useState<string | null>(null);
  const [notesFor, setNotesFor] = useState<string[]>([]);
  const data = useLocalQuery((r) => ({ session: r.sessions.get(sessionId), timer: r.sessions.restTimer() }), [sessionId]);
  const { session } = data;
  // Previous results exclude this session, so set saves cannot change them: re-query only when the
  // exercise list changes, not on every committed set (one query per exercise).
  const exerciseKeys = (session?.exercises ?? []).map((e) => e.exerciseKey).join('|');
  const previous = useMemo(
    () => new Map(exerciseKeys ? exerciseKeys.split('|').map((k) => [k, repos.sessions.previousResults(k, sessionId)]) : []),
    [repos, exerciseKeys, sessionId],
  );

  const run = (write: () => void): boolean => {
    try {
      write();
      return true;
    } catch (e) {
      Alert.alert(t('logger.couldNotSave'), errorMessage(e));
      return false;
    }
  };

  if (!session) {
    return (
      <Screen>
        <ThemedText>{t('logger.gone')}</ThemedText>
      </Screen>
    );
  }
  if (session.status === 'completed') {
    return (
      <Screen>
        <ThemedText>{t('logger.finished')}</ThemedText>
        <Button label={t('logger.viewSummary')} onPress={() => router.replace({ pathname: '/training/summary/[id]', params: { id: sessionId } })} />
      </Screen>
    );
  }

  function finish() {
    const hasCompleted = session!.exercises.some((e) => e.sets.some((s) => s.completed));
    if (!hasCompleted) {
      Alert.alert(t('logger.noCompletedTitle'), t('logger.noCompletedBody'), [
        { text: t('logger.keepLogging'), style: 'cancel' },
        { text: t('logger.discard'), style: 'destructive', onPress: () => run(() => (repos.sessions.discard(sessionId), router.back())) },
      ]);
      return;
    }
    const finished = run(() => {
      repos.sessions.finish(sessionId);
      router.replace({ pathname: '/training/summary/[id]', params: { id: sessionId } });
    });
    // Fire-and-forget, only after the write succeeded; the finish never waits on it.
    if (finished) haptic('success');
  }

  const timerForThis = data.timer?.sessionId === sessionId ? data.timer : null;
  const exercises = session.exercises;
  const firstOpen = exercises.find((e) => e.sets.some((x) => !x.completed)) ?? exercises.at(-1);
  const open = exercises.find((e) => e.id === openId) ?? firstOpen;
  const openIndex = open ? exercises.indexOf(open) : -1;
  // "Next": the first unfinished exercise after the open one.
  const next = exercises.find((e, i) => i > openIndex && e.sets.some((x) => !x.completed));
  const totalSets = exercises.reduce((n, e) => n + e.sets.length, 0);
  const doneSets = exercises.reduce((n, e) => n + e.sets.filter((x) => x.completed).length, 0);
  const rest = (
    <RestTimerBanner
      timer={timerForThis}
      onDismiss={() => run(() => repos.sessions.clearRestTimer())}
      onExtend={() => run(() => repos.sessions.extendRestTimer(15))}
      panel={desktop}
    />
  );
  const discardButton = (
    <PressableButton
      variant="ghost"
      label={t('logger.discardWorkout')}
      onPress={() =>
        confirmDestructive(
          t('logger.discardTitle'),
          t('logger.discardBody'),
          t('logger.discard'),
          () =>
            run(() => {
              repos.sessions.discard(sessionId);
              router.back();
            }),
          t('logger.cancel'),
        )
      }
    />
  );

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={[styles.flex, desktop && styles.desktopRow]} edges={['bottom', 'left', 'right']}>
        <ScrollView style={desktop ? styles.desktopMain : undefined} contentContainerStyle={desktop ? styles.contentDesktop : styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <View style={styles.headerText}>
              <ThemedText accessibilityRole="header" style={[styles.title, desktop && styles.titleDesktop]}>
                {session.name}
              </ThemedText>
              {/* Fixed one-line slot: the sync state must not move the sets below when it changes. Desktop shows it in the panel. */}
              {session.conflict ? (
                <SyncBadge meta={session} />
              ) : desktop ? null : (
                <ThemedText type="small" themeColor="textSecondary">
                  {t('logger.savedLocal')}
                </ThemedText>
              )}
            </View>
            {desktop ? null : <ElapsedClock startedAt={session.startedAt} />}
          </View>
          {desktop ? null : rest}

          {exercises.length === 0 ? <ThemedText themeColor="textSecondary">{t('logger.noExercises')}</ThemedText> : null}
          {exercises.map((ex, i) => {
            const prev = previous.get(ex.exerciseKey) ?? null;
            const done = ex.sets.filter((x) => x.completed).length;
            const setsDone = t('logger.setsDone', { done, total: ex.sets.length });
            const rest = ex.restSeconds ?? DEFAULT_REST_SECONDS;
            if (ex !== open) {
              const last = previousSetText(prev, 0, unit, t);
              const meta = [
                ex === next ? t('logger.next') : null,
                setsDone,
                ex === next && last ? t('logger.lastTime', { value: last }) : null,
              ]
                .filter(Boolean)
                .join(' · ');
              return (
                <Pressable
                  key={ex.id}
                  accessibilityRole="button"
                  accessibilityLabel={t('logger.openExercise', { name: ex.exerciseName, meta })}
                  onPress={() => setOpenId(ex.id)}
                  style={[styles.collapsed, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
                  <ThemedText style={styles.collapsedName}>{ex.exerciseName}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary" style={styles.meta}>
                    {meta}
                  </ThemedText>
                </Pressable>
              );
            }
            const showNotes = ex.notes !== '' || notesFor.includes(ex.id);
            return (
              <View key={ex.id} style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
                <View style={styles.cardHeader}>
                  <View style={styles.headerText}>
                    <ThemedText accessibilityRole="header" style={styles.exerciseName}>
                      {ex.exerciseName}
                    </ThemedText>
                    <ThemedText type="small" themeColor="textSecondary" style={styles.meta}>
                      {ex.restSeconds ? `${setsDone} · ${t('logger.restMeta', { time: formatClock(ex.restSeconds * 1000) })}` : setsDone}
                    </ThemedText>
                  </View>
                  <OverflowMenu
                    accessibilityLabel={t('logger.options', { name: ex.exerciseName })}
                    items={[
                      { label: t('logger.moveUp', { name: ex.exerciseName }), disabled: i === 0, onPress: () => run(() => repos.sessions.moveExercise(sessionId, ex.id, i - 1)) },
                      {
                        label: t('logger.moveDown', { name: ex.exerciseName }),
                        disabled: i === exercises.length - 1,
                        onPress: () => run(() => repos.sessions.moveExercise(sessionId, ex.id, i + 1)),
                      },
                      { label: t('logger.notes'), onPress: () => setNotesFor((ids) => [...ids, ex.id]) },
                      { label: t('logger.restNow', { time: formatClock(rest * 1000) }), onPress: () => run(() => repos.sessions.startRestTimer(sessionId, rest)) },
                      ...ex.sets.map((x, j) => ({
                        label: t('logger.removeSet', { n: j + 1 }),
                        destructive: true,
                        onPress: () =>
                          confirmDestructive(
                            t('logger.removeSetTitle'),
                            t('logger.removeSetBody', { n: j + 1 }),
                            t('logger.remove'),
                            () => run(() => repos.sessions.removeSet(sessionId, x.id)),
                            t('logger.cancel'),
                          ),
                      })),
                      {
                        label: t('logger.removeExercise', { name: ex.exerciseName }),
                        destructive: true,
                        onPress: () =>
                          confirmDestructive(
                            t('logger.removeExerciseTitle'),
                            t('logger.removeExerciseBody', { name: ex.exerciseName }),
                            t('logger.remove'),
                            () => run(() => repos.sessions.removeExercise(sessionId, ex.id)),
                            t('logger.cancel'),
                          ),
                      },
                    ]}
                  />
                </View>
                {ex.sets.length > 0 ? <SetHeader unit={unit} /> : null}
                {ex.sets.map((x, j) => (
                  <SetRow
                    key={x.id}
                    set={x}
                    index={j}
                    unit={unit}
                    previous={previousSetText(prev, j, unit, t)}
                    handlers={{
                      onCommitReps: (reps) => run(() => repos.sessions.updateSet(sessionId, x.id, { reps })),
                      onCommitLoad: (loadGrams) => run(() => repos.sessions.updateSet(sessionId, x.id, { loadGrams })),
                      onToggle: (completed) => {
                        // Working on this card keeps it open, even once its last set is done.
                        setOpenId(ex.id);
                        return run(() => {
                          const before = repos.sessions.restTimer()?.endsAt;
                          repos.sessions.setCompleted(sessionId, x.id, completed);
                          // The repository may start the rest timer itself; start it here only if it did not.
                          if (completed && ex.restSeconds && repos.sessions.restTimer()?.endsAt === before) {
                            repos.sessions.startRestTimer(sessionId, ex.restSeconds);
                          }
                        });
                      },
                    }}
                  />
                ))}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('logger.addSetTo', { name: ex.exerciseName })}
                  onPress={() => run(() => repos.sessions.addSet(sessionId, ex.id))}
                  style={[styles.addSet, { borderColor: theme.borderStrong }]}>
                  <ThemedText style={styles.addSetText}>{t('logger.addSetPlus')}</ThemedText>
                </Pressable>
                {showNotes ? (
                  <NotesField
                    key={ex.notes}
                    label={t('logger.exerciseNotes', { name: ex.exerciseName })}
                    value={ex.notes}
                    onCommit={(notes) => run(() => repos.sessions.setExerciseNotes(sessionId, ex.id, notes))}
                  />
                ) : null}
              </View>
            );
          })}

          <ExercisePicker visible={picking} onClose={() => setPicking(false)} onSelect={(e) => run(() => repos.sessions.addExercise(sessionId, e.key))} />
          {desktop ? <PressableButton variant="secondary" label={t('logger.addExercise')} onPress={() => setPicking(true)} /> : null}
          <NotesField key={session.notes} label={t('logger.workoutNotes')} value={session.notes} onCommit={(notes) => run(() => repos.sessions.setNotes(sessionId, notes))} />
          {desktop ? null : discardButton}
        </ScrollView>
        {desktop ? (
          <ScrollView style={styles.aside} contentContainerStyle={styles.asideContent}>
            <View style={[styles.panelCard, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
              <ThemedText themeColor="textSecondary" style={styles.panelLabel}>
                {t('logger.time')}
              </ThemedText>
              <ElapsedClock startedAt={session.startedAt} large />
              <ThemedText themeColor="textSecondary" style={styles.meta}>
                {t('logger.savedLocal')}
              </ThemedText>
              <View style={styles.panelRow}>
                <ThemedText style={[styles.meta, styles.flex]}>{t('logger.setsDoneLabel')}</ThemedText>
                <ThemedText style={[styles.meta, styles.nums]}>{t('logger.setsDone', { done: doneSets, total: totalSets })}</ThemedText>
              </View>
              <View
                accessible
                accessibilityRole="progressbar"
                accessibilityLabel={t('logger.setsDone', { done: doneSets, total: totalSets })}
                accessibilityValue={{ min: 0, max: Math.max(1, totalSets), now: doneSets }}
                style={[styles.restTrack, { backgroundColor: theme.track }]}>
                <View style={[styles.restFill, { width: `${totalSets ? (doneSets / totalSets) * 100 : 0}%`, backgroundColor: theme.brand }]} />
              </View>
            </View>
            {rest}
            {Platform.OS === 'web' ? (
              <View style={[styles.panelCard, { borderColor: theme.border }]}>
                <ThemedText themeColor="textSecondary" style={styles.meta}>
                  {t('logger.keyEnter')}
                </ThemedText>
                <ThemedText themeColor="textSecondary" style={styles.meta}>
                  {t('logger.keyTab')}
                </ThemedText>
              </View>
            ) : null}
            <PressableButton size="lg" label={t('logger.finish')} onPress={finish} />
            {discardButton}
          </ScrollView>
        ) : (
          <View style={[styles.footer, { backgroundColor: theme.backgroundElement, borderTopColor: theme.border }]}>
            <View style={styles.footerSecondary}>
              <PressableButton variant="secondary" label={t('logger.addExercise')} onPress={() => setPicking(true)} />
            </View>
            <View style={styles.footerPrimary}>
              <PressableButton label={t('logger.finishShort')} accessibilityLabel={t('logger.finish')} onPress={finish} />
            </View>
          </View>
        )}
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { gap: 12, padding: 16, paddingBottom: 24, width: '100%', maxWidth: 720, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerText: { flex: 1, minWidth: 0 },
  title: { fontFamily: 'Nunito_900Black', fontSize: 20, lineHeight: 26 },
  clock: { fontFamily: 'Nunito_900Black', fontSize: 20, lineHeight: 26 },
  clockLarge: { fontSize: 40, lineHeight: 48 },
  titleDesktop: { fontSize: 30, lineHeight: 38 },
  desktopRow: { flexDirection: 'row', justifyContent: 'center', gap: 28, paddingHorizontal: 40 },
  desktopMain: { flex: 1, maxWidth: 740 },
  contentDesktop: { gap: 14, paddingTop: 32, paddingBottom: 32 },
  aside: { width: 330, flexGrow: 0 },
  asideContent: { gap: 14, paddingTop: 32, paddingBottom: 32 },
  panelCard: { gap: 8, padding: 18, borderRadius: 22, borderWidth },
  panelLabel: { fontFamily: 'Nunito_800ExtraBold', fontSize: 13, lineHeight: 18 },
  panelBig: { fontFamily: 'Nunito_900Black', fontSize: 34, lineHeight: 42, fontVariant: ['tabular-nums'] },
  panelRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nums: { fontVariant: ['tabular-nums'] },
  rest: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingRight: 10, paddingLeft: 14, borderRadius: 16, borderWidth },
  restBody: { flex: 1, gap: 6 },
  restText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 14, lineHeight: 20, fontVariant: ['tabular-nums'] },
  restTrack: { height: 8, borderRadius: radii.pill, overflow: 'hidden' },
  restFill: { height: '100%', borderRadius: radii.pill },
  restButton: { minHeight: 44, minWidth: 44, paddingHorizontal: 12, borderRadius: 12, borderWidth, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  restButtonText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 14, lineHeight: 20 },
  card: { gap: 8, paddingTop: 14, paddingHorizontal: 12, paddingBottom: 12, borderRadius: 24, borderWidth },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 2 },
  exerciseName: { fontFamily: 'Nunito_900Black', fontSize: 18, lineHeight: 24 },
  meta: { fontFamily: 'Nunito_700Bold', fontSize: 13, lineHeight: 18 },
  collapsed: { padding: 14, borderRadius: 20, borderWidth, gap: 2 },
  collapsedName: { fontFamily: 'Nunito_900Black', fontSize: 17, lineHeight: 23 },
  addSet: { minHeight: 44, borderRadius: 14, borderWidth, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  addSetText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 15, lineHeight: 20 },
  footer: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 14, borderTopWidth: borderWidth },
  footerSecondary: { flex: 1 },
  footerPrimary: { flex: 1.2 },
});
