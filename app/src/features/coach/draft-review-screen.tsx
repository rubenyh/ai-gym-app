import { useMutation, useQuery } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CoachCharacter } from '@/components/characters/characters';
import { FormMessage } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Icon, PressableButton } from '@/components/ui';
import type { CoachDraftContent, CoachDraftResponse } from '@/domain/contracts';
import { useLocalQuery, useRepositories } from '@/db/repositories-context';
import { borderWidth, minTouchTarget, spacing } from '@/design/tokens';
import { useTeam } from '@/features/account/team';
import { useTheme } from '@/hooks/use-theme';
import { useLocale, useT } from '@/i18n';
import { CoachApiError, coachClient } from '@/services/coach-client';

import { buildApprovalDoc, changeSummary, dayMinutes, isStale, validateEdited, weekdayName } from './approval';
import { coachErrorText, CoachQueryProvider, coachQueryClient, draftKey } from './ui';

/** COACH-01/02 (design "CoachBorrador"): review, edit, approve (explicit, once) or discard (changes nothing locally). */
export function DraftReviewScreen() {
  const { draftId } = useLocalSearchParams<{ draftId: string }>();
  return (
    <CoachQueryProvider>
      <DraftLoader draftId={String(draftId)} />
    </CoachQueryProvider>
  );
}

/**
 * Where the review is shown: its own route (closing goes back), or embedded in the desktop coach panel (HANDOFF
 * WebCoach: the proposal stays in the right panel; closing hides it and the chat stays put).
 */
const DraftHost = createContext<{ embedded: boolean; close: () => void }>({ embedded: false, close: () => router.back() });

/** Desktop coach panel: the same review, approve and discard flow without leaving the chat. */
export function DraftPanel({ draftId, onClose }: { draftId: string; onClose: () => void }) {
  return (
    <DraftHost.Provider value={{ embedded: true, close: onClose }}>
      <DraftLoader key={draftId} draftId={draftId} />
    </DraftHost.Provider>
  );
}

function Shell({ children, footer, badge }: { children: ReactNode; footer?: ReactNode; badge?: { label: string; active: boolean } }) {
  const t = useT();
  const theme = useTheme();
  const { embedded } = useContext(DraftHost);
  const badgeView = badge ? (
    <View style={[styles.badge, { backgroundColor: badge.active ? theme.brand : theme.warmSoft }]}>
      <ThemedText style={[styles.badgeText, { color: badge.active ? theme.onBrand : theme.text }]}>{badge.label}</ThemedText>
    </View>
  ) : null;
  if (embedded)
    return (
      <View style={styles.flex}>
        <View style={styles.panelHead}>
          <ThemedText accessibilityRole="header" style={[styles.panelTitle, styles.flex]}>
            {t('draft.title')}
          </ThemedText>
          {badgeView}
        </View>
        <ScrollView contentContainerStyle={styles.panelContent} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
        {footer ? <View style={[styles.panelFooter, { borderTopColor: theme.border }]}>{footer}</View> : null}
      </View>
    );
  return (
    <ThemedView style={styles.flex}>
      <Stack.Screen
        options={{
          title: t('draft.title'),
          headerRight: badgeView ? () => badgeView : undefined,
        }}
      />
      <SafeAreaView style={styles.flex} edges={['left', 'right', 'bottom']}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
        {footer ? <View style={[styles.footer, { backgroundColor: theme.background, borderTopColor: theme.border }]}>{footer}</View> : null}
      </SafeAreaView>
    </ThemedView>
  );
}

function DraftLoader({ draftId }: { draftId: string }) {
  const t = useT();
  const { close } = useContext(DraftHost);
  const query = useQuery({
    queryKey: draftKey(draftId),
    queryFn: () => coachClient.getDraft(draftId),
    refetchInterval: (q) => (q.state.data?.status === 'pending' ? 2000 : false),
  });
  if (query.isLoading || query.data?.status === 'pending') {
    return (
      <Shell>
        <ActivityIndicator accessibilityLabel={t('draft.loading')} />
      </Shell>
    );
  }
  if (!query.data) {
    return (
      <Shell footer={<PressableButton label={t('coach.retry')} onPress={() => query.refetch()} />}>
        <FormMessage text={query.error instanceof CoachApiError ? coachErrorText(query.error, t) : query.error instanceof Error ? query.error.message : query.isPaused ? t('coach.offline') : t('draft.loadError')} />
      </Shell>
    );
  }
  const d = query.data;
  if (d.status !== 'ready' || !d.draft) {
    const text =
      d.status === 'approved' ? t('draft.alreadyApproved')
      : d.status === 'cancelled' ? t('draft.cancelled')
      : (d.error ? coachErrorText(d.error, t) : (d.clarification?.question ?? t('draft.cannotReview')));
    return (
      <Shell footer={<PressableButton variant="secondary" label={t('draft.backToChat')} onPress={close} />}>
        <ThemedText>{text}</ThemedText>
      </Shell>
    );
  }
  return <DraftEditor draft={d} initial={d.draft} />;
}

const toInt = (s: string) => (s.trim() === '' ? Number.NaN : Number(s));
const numText = (n: number) => (Number.isNaN(n) ? '' : String(n));
type DraftExercise = CoachDraftContent['days'][number]['exercises'][number];

function DraftEditor({ draft, initial }: { draft: CoachDraftResponse; initial: CoachDraftContent }) {
  const t = useT();
  const locale = useLocale();
  const theme = useTheme();
  const { coach } = useTeam();
  const repos = useRepositories();
  const { close } = useContext(DraftHost);
  const [content, setContent] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [approvedProgramId, setApprovedProgramId] = useState<string | null>(null);
  // One approval ID per review: a repeated tap re-sends the same command, which applies once.
  const [approvalId] = useState(() => randomUUID());
  const approving = useRef(false);
  const local = useLocalQuery(
    (r) => ({
      active: r.programs.active(),
      approved: approvedProgramId ? (r.programs.list().find((p) => p.id === approvedProgramId) ?? null) : null,
    }),
    [approvedProgramId],
  );
  const stale = !approvedProgramId && isStale(draft, local.active);

  const cancel = useMutation({
    mutationFn: () => coachClient.cancelDraft(draft.draftId),
    onSuccess: (r) => {
      coachQueryClient.setQueryData(draftKey(draft.draftId), r);
      close();
    },
    onError: (e) => setError(e instanceof CoachApiError ? coachErrorText(e, t) : t('draft.cancelError')),
  });

  const edit = (day: number, ex: number, patch: Partial<DraftExercise>) =>
    setContent((c) => ({
      ...c,
      days: c.days.map((d, i) => (i !== day ? d : { ...d, exercises: d.exercises.map((e, j) => (j === ex ? { ...e, ...patch } : e)) })),
    }));
  const remove = (day: number, ex: number) =>
    setContent((c) => ({
      ...c,
      days: c.days.map((d, i) => (i !== day ? d : { ...d, exercises: d.exercises.filter((_, j) => j !== ex) })),
    }));

  const approve = () => {
    if (approving.current) return;
    const invalid = validateEdited(content, t);
    if (invalid) return setError(invalid);
    approving.current = true;
    try {
      const doc = buildApprovalDoc(approvalId, draft, content, randomUUID, (key) => repos.catalog.get(key)?.loadMode ?? 'external');
      repos.programs.applyCoachApproval(doc);
      setError(null);
      setApprovedProgramId(doc.program.id);
    } catch (e) {
      approving.current = false;
      setError(e instanceof Error ? e.message : t('draft.saveError'));
    }
  };

  // Once the editor closes, the cached draft reads 'approved' so the chat card says "Activo" (the server agrees after sync).
  useEffect(() => {
    if (!approvedProgramId) return;
    return () => void coachQueryClient.setQueryData(draftKey(draft.draftId), { ...draft, status: 'approved' as const });
  }, [approvedProgramId, draft]);

  const approved = !!approvedProgramId;
  const synced = local.approved?.serverRevision != null;
  const routineOf = (id: string) => repos.routines.get(id);

  const footer = approved ? (
    <>
      <View accessibilityRole="alert" style={[styles.banner, { backgroundColor: theme.brand }]}>
        <Icon name="check" size={22} strokeWidth={3} color={theme.onBrand} />
        <View style={styles.flex}>
          <ThemedText style={[styles.bannerTitle, { color: theme.onBrand }]}>{t('draft.activated')}</ThemedText>
          <ThemedText style={[styles.bannerText, { color: theme.onBrand }]}>{synced ? t('draft.synced') : t('draft.pendingSync')}</ThemedText>
        </View>
      </View>
      <PressableButton variant="secondary" label={t('draft.backToChat')} onPress={close} />
    </>
  ) : (
    <>
      <FormMessage text={error} />
      {stale ? <FormMessage text={t('draft.stale')} /> : null}
      <View style={styles.row}>
        <View style={styles.flex}>
          <PressableButton variant="secondary" label={editing ? t('draft.doneEditing') : t('draft.edit')} onPress={() => setEditing((e) => !e)} />
        </View>
        <View style={styles.flex}>
          <PressableButton variant="secondary" label={t('draft.discard')} busy={cancel.isPending} onPress={() => cancel.mutate()} />
        </View>
      </View>
      {stale ? null : <PressableButton size="lg" label={t('draft.approve')} onPress={approve} />}
    </>
  );

  return (
    <Shell footer={footer} badge={{ label: approved ? t('coach.badgeActive') : t('draft.badge'), active: approved }}>
      <View style={styles.coachRow}>
        <CoachCharacter who={coach} mood="proud" size={72} />
        <View style={[styles.bubble, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
          <ThemedText style={styles.bubbleTitle}>{content.title}</ThemedText>
          <ThemedText style={styles.bubbleText}>{content.explanation}</ThemedText>
          {content.assumptions.map((a) => (
            <ThemedText key={a} themeColor="textSecondary" style={styles.small}>
              • {a}
            </ThemedText>
          ))}
        </View>
      </View>

      <View style={[styles.changes, { backgroundColor: theme.brandSoft }]}>
        <ThemedText accessibilityRole="header" style={[styles.changesTitle, { color: theme.brand }]}>
          {t('draft.whatChanges')}
        </ThemedText>
        {changeSummary(content, local.active, routineOf, t, locale).map((line) => (
          <ThemedText key={line} style={styles.changeLine}>
            {line}
          </ThemedText>
        ))}
      </View>

      <View accessibilityLabel={t('draft.week')} style={[styles.week, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
        {[1, 2, 3, 4, 5, 6, 7].map((w) => {
          const day = content.days.find((d) => d.weekday === w);
          return (
            <View
              key={w}
              accessible
              accessibilityLabel={`${weekdayName(w, locale, 'long')}: ${day ? `${day.routineName}, ${t('draft.dayMeta', { exercises: day.exercises.length, minutes: dayMinutes(day) })}` : t('draft.restDay')}`}
              style={[styles.weekRow, w < 7 && { borderBottomWidth: borderWidth, borderBottomColor: theme.backgroundSelected }]}>
              <ThemedText themeColor="textSecondary" style={styles.weekDay}>
                {weekdayName(w, locale, 'narrow')}
              </ThemedText>
              <ThemedText style={[styles.weekName, !day && { color: theme.textSecondary, fontFamily: 'Nunito_600SemiBold' }]}>
                {day ? day.routineName : t('draft.restDay')}
              </ThemedText>
              {day ? (
                <ThemedText themeColor="textSecondary" style={styles.weekMeta}>
                  {t('draft.dayMeta', { exercises: day.exercises.length, minutes: dayMinutes(day) })}
                </ThemedText>
              ) : null}
            </View>
          );
        })}
      </View>

      {editing
        ? content.days.map((day, di) => (
            <View key={day.weekday} style={[styles.dayEdit, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
              <ThemedText accessibilityRole="header" style={styles.dayTitle}>
                {weekdayName(day.weekday, locale, 'long')} · {day.routineName}
              </ThemedText>
              {day.exercises.map((e, ei) => (
                <View key={e.exerciseKey} style={styles.exercise}>
                  <View style={styles.exerciseHead}>
                    <ThemedText style={[styles.exerciseName, styles.flex]}>{e.exerciseName}</ThemedText>
                    <Pressable accessibilityRole="button" accessibilityLabel={t('routine.remove', { name: e.exerciseName })} onPress={() => remove(di, ei)} style={styles.remove}>
                      <Icon name="close" size={18} strokeWidth={2.6} color={theme.textSecondary} />
                    </Pressable>
                  </View>
                  <View style={styles.fields}>
                    <NumField label={t('draft.sets')} a11y={t('draft.setsA11y', { name: e.exerciseName })} value={numText(e.sets)} onChange={(v) => edit(di, ei, { sets: toInt(v) })} />
                    <NumField label={t('draft.repsMin')} a11y={t('draft.repsMinA11y', { name: e.exerciseName })} value={numText(e.repsMin)} onChange={(v) => edit(di, ei, { repsMin: toInt(v) })} />
                    <NumField label={t('draft.repsMax')} a11y={t('draft.repsMaxA11y', { name: e.exerciseName })} value={numText(e.repsMax)} onChange={(v) => edit(di, ei, { repsMax: toInt(v) })} />
                    <NumField
                      label={t('draft.rest')}
                      a11y={t('draft.restA11y', { name: e.exerciseName })}
                      value={e.restSeconds === null ? '' : numText(e.restSeconds)}
                      onChange={(v) => edit(di, ei, { restSeconds: v.trim() === '' ? null : toInt(v) })}
                    />
                  </View>
                </View>
              ))}
            </View>
          ))
        : null}

      <ThemedText themeColor="textSecondary" style={styles.small}>
        {t('draft.loadsNote')}
      </ThemedText>
    </Shell>
  );
}

function NumField({ label, a11y, value, onChange }: { label: string; a11y: string; value: string; onChange: (v: string) => void }) {
  const theme = useTheme();
  return (
    <View style={styles.field}>
      <ThemedText type="caption" themeColor="textSecondary">
        {label}
      </ThemedText>
      <TextInput
        accessibilityLabel={a11y}
        keyboardType="number-pad"
        value={value}
        onChangeText={onChange}
        style={[styles.input, { color: theme.text, backgroundColor: theme.background, borderColor: theme.border }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  content: { gap: 12, padding: spacing.screenPhone, paddingTop: 14, width: '100%', maxWidth: 640, alignSelf: 'center' },
  panelHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, paddingTop: 18, paddingBottom: 8 },
  panelTitle: { fontFamily: 'Nunito_900Black', fontSize: 18, lineHeight: 24 },
  panelContent: { gap: 12, paddingHorizontal: 18, paddingBottom: 14 },
  panelFooter: { gap: 10, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 16, borderTopWidth: borderWidth },
  footer: { gap: 10, paddingHorizontal: spacing.screenPhone, paddingTop: 12, paddingBottom: 14, borderTopWidth: borderWidth },
  row: { flexDirection: 'row', gap: 10 },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, marginHorizontal: 8 },
  badgeText: { fontFamily: 'Nunito_900Black', fontSize: 12, lineHeight: 16 },
  coachRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  bubble: { flex: 1, minWidth: 0, gap: 6, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 16, borderTopLeftRadius: 4, borderWidth },
  bubbleTitle: { fontFamily: 'Nunito_900Black', fontSize: 16, lineHeight: 22 },
  bubbleText: { fontFamily: 'Nunito_700Bold', fontSize: 14, lineHeight: 20 },
  small: { fontFamily: 'Nunito_700Bold', fontSize: 12, lineHeight: 17 },
  changes: { gap: 4, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 18 },
  changesTitle: { fontFamily: 'Nunito_800ExtraBold', fontSize: 13, lineHeight: 18, marginBottom: 2 },
  changeLine: { fontFamily: 'Nunito_700Bold', fontSize: 14, lineHeight: 20 },
  week: { borderRadius: 18, borderWidth, paddingHorizontal: 14, paddingVertical: 2 },
  weekRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 42, paddingVertical: 6 },
  weekDay: { width: 28, fontFamily: 'Nunito_900Black', fontSize: 14, lineHeight: 20 },
  weekName: { flex: 1, fontFamily: 'Nunito_800ExtraBold', fontSize: 15, lineHeight: 20 },
  weekMeta: { fontFamily: 'Nunito_700Bold', fontSize: 13, lineHeight: 18 },
  dayEdit: { gap: 10, padding: 12, borderRadius: 18, borderWidth },
  dayTitle: { fontFamily: 'Nunito_900Black', fontSize: 16, lineHeight: 22 },
  exercise: { gap: 6 },
  exerciseHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  exerciseName: { fontFamily: 'Nunito_800ExtraBold', fontSize: 15, lineHeight: 20 },
  remove: { width: minTouchTarget, height: minTouchTarget, alignItems: 'center', justifyContent: 'center' },
  fields: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  field: { flexGrow: 1, flexBasis: 70, gap: 4 },
  input: { minHeight: minTouchTarget, borderRadius: 12, borderWidth, paddingHorizontal: 10, fontFamily: 'Nunito_800ExtraBold', fontSize: 16 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 16 },
  bannerTitle: { fontFamily: 'Nunito_900Black', fontSize: 15, lineHeight: 20 },
  bannerText: { fontFamily: 'Nunito_700Bold', fontSize: 13, lineHeight: 18 },
});
