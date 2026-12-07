import { randomUUID } from 'expo-crypto';
import { router, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PetCharacter } from '@/components/characters/characters';
import { FormMessage } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Icon, PressableButton, SegmentedControl } from '@/components/ui';
import { useLocalQuery, useRepositories } from '@/db/repositories-context';
import { useEntering } from '@/design/motion';
import { borderWidth, minTouchTarget, spacing } from '@/design/tokens';
import { routineDoc, type LoadMode, type RoutineDoc } from '@/domain/contracts';
import type { ExerciseSummary } from '@/domain/repositories';
import { formatWeight, parseWeight, type WeightUnit } from '@/domain/units';
import { useTeam } from '@/features/account/team';
import { ExercisePicker } from '@/features/catalog/catalog-screen';
import { petStageForLevel } from '@/features/gamification/rules';
import { useTheme } from '@/hooks/use-theme';
import { useT, type MessageKey, type Translate } from '@/i18n';

import { confirmDestructive, errorMessage, formatClock, parseReps, routineMinutes, SyncBadge, useWeightUnit } from './common';
import { loadLabel } from './set-row';

type DraftSet = { id: string; reps: string; load: string };
type DraftExercise = { id: string; exerciseKey: string; exerciseName: string; notes: string; rest: string; loadMode: LoadMode; sets: DraftSet[] };

const LOAD_MODES: readonly LoadMode[] = ['external', 'bodyweight', 'assisted'];
const MAX_SETS = 50;
/** How long the "saved" toast shows before the editor closes. The routine is already saved when it appears. */
const TOAST_MS = 1200;

function toDraft(doc: RoutineDoc, unit: WeightUnit): DraftExercise[] {
  return doc.exercises.map((e) => ({
    id: e.id,
    exerciseKey: e.exerciseKey,
    exerciseName: e.exerciseName,
    notes: e.notes,
    rest: e.restSeconds === null ? '' : String(e.restSeconds),
    loadMode: e.sets[0]?.loadMode ?? 'external',
    sets: e.sets.map((s) => ({ id: s.id, reps: s.targetReps === null ? '' : String(s.targetReps), load: formatWeight(s.targetLoadGrams, unit, false) })),
  }));
}

/** Converts the editable draft into a routine document, or returns a user-facing error. */
export function buildRoutine(
  base: Pick<RoutineDoc, 'id' | 'archived' | 'origin'>,
  name: string,
  notes: string,
  exercises: DraftExercise[],
  unit: WeightUnit,
  t: Translate,
): RoutineDoc | string {
  const out: RoutineDoc['exercises'] = [];
  for (const [i, e] of exercises.entries()) {
    const rest = parseReps(e.rest);
    if (Number.isNaN(rest) || (rest !== null && rest > 3600)) return t('routine.errRest', { name: e.exerciseName });
    const sets = [];
    for (const [j, s] of e.sets.entries()) {
      const reps = parseReps(s.reps);
      if (Number.isNaN(reps)) return t('routine.errReps', { name: e.exerciseName, n: j + 1 });
      const load = e.loadMode === 'bodyweight' ? null : parseWeight(s.load, unit);
      if (load !== null && (Number.isNaN(load) || load > 1_000_000)) return t('routine.errLoad', { name: e.exerciseName, n: j + 1, unit });
      sets.push({ id: s.id, position: j, targetReps: reps, targetLoadGrams: load, loadMode: e.loadMode });
    }
    out.push({ id: e.id, position: i, exerciseKey: e.exerciseKey, exerciseName: e.exerciseName, notes: e.notes, restSeconds: rest, sets });
  }
  const parsed = routineDoc.safeParse({ ...base, name: name.trim(), notes, exercises: out });
  if (!parsed.success) return name.trim() ? t('routine.errLimits') : t('routine.errName');
  return parsed.data;
}

/** "6–8 reps · descanso 1:30" from whatever targets the draft has. */
export function exerciseMeta(e: Pick<DraftExercise, 'rest' | 'sets'>, t: Translate): string {
  const reps = e.sets.map((s) => parseReps(s.reps)).filter((r): r is number => typeof r === 'number' && !Number.isNaN(r));
  const rest = parseReps(e.rest);
  const parts = [
    reps.length ? t('logger.targetReps', { reps: Math.min(...reps) === Math.max(...reps) ? reps[0] : `${Math.min(...reps)}–${Math.max(...reps)}` }) : null,
    typeof rest === 'number' && !Number.isNaN(rest) ? t('logger.restMeta', { time: formatClock(rest * 1000) }) : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : t('routine.noTargets');
}

function move<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/** Routine create/edit (PLAN-01). Edits a local draft; saves the whole document at once. */
export function RoutineEditor({ id }: { id: string }) {
  const t = useT();
  const theme = useTheme();
  const repos = useRepositories();
  const unit = useWeightUnit();
  const isNew = id === 'new';
  const [existing] = useState(() => (isNew ? null : repos.routines.get(id)));
  const [base] = useState(() => ({ id: existing?.id ?? randomUUID(), archived: existing?.archived ?? false, origin: existing?.origin ?? ('manual' as const) }));
  const [name, setName] = useState(existing?.name ?? '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [exercises, setExercises] = useState<DraftExercise[]>(() => (existing ? toDraft(existing, unit) : []));
  const [openId, setOpenId] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => (router.canGoBack() ? router.back() : router.replace('/workouts')), TOAST_MS);
    return () => clearTimeout(timer);
  }, [saved]);

  if (!isNew && !existing) {
    return (
      <ThemedView style={[styles.flex, styles.content]}>
        <FormMessage text={t('routine.notFound')} />
      </ThemedView>
    );
  }

  const update = (i: number, patch: Partial<DraftExercise>) => setExercises((list) => list.map((e, j) => (j === i ? { ...e, ...patch } : e)));

  function addExercise(e: ExerciseSummary) {
    const sets = [0, 1, 2].map(() => ({ id: randomUUID(), reps: '', load: '' }));
    setExercises((list) => [...list, { id: randomUUID(), exerciseKey: e.key, exerciseName: e.name, notes: '', rest: '90', loadMode: e.loadMode, sets }]);
  }

  function save() {
    if (saved) return;
    const doc = buildRoutine(base, name, notes, exercises, unit, t);
    if (typeof doc === 'string') return setError(doc);
    try {
      repos.routines.save(doc);
      setError(null);
      setSaved(true);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  const totalSets = exercises.reduce((n, e) => n + e.sets.length, 0);
  const minutes = routineMinutes({
    exercises: exercises.map((e) => {
      const rest = parseReps(e.rest);
      return { sets: e.sets, restSeconds: rest === null || Number.isNaN(rest) ? null : rest };
    }),
  });
  const summary = [t('workouts.exercises', { count: exercises.length }), t('common.sets', { count: totalSets }), t('workouts.minutes', { minutes })].join(' · ');

  return (
    <ThemedView style={styles.flex}>
      <Stack.Screen
        options={{
          title: t(isNew ? 'routine.new' : 'routine.edit'),
          headerTitleAlign: 'center',
          headerLeft: () => (
            <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.headerButton}>
              <ThemedText themeColor="textSecondary" style={styles.headerText}>
                {t('menu.cancel')}
              </ThemedText>
            </Pressable>
          ),
          headerRight: () => (
            <Pressable accessibilityRole="button" onPress={save} disabled={saved} style={styles.headerButton}>
              <ThemedText style={[styles.headerText, styles.headerSave, { color: theme.brand }]}>{t('routine.save')}</ThemedText>
            </Pressable>
          ),
        }}
      />
      <SafeAreaView style={styles.flex} edges={['left', 'right', 'bottom']}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {existing ? <SyncBadge meta={existing} /> : null}
          <View style={styles.field}>
            <ThemedText themeColor="textSecondary" style={styles.label}>
              {t('routine.name')}
            </ThemedText>
            <TextInput
              accessibilityLabel={t('routine.name')}
              value={name}
              onChangeText={setName}
              maxLength={100}
              placeholder={t('routine.namePlaceholder')}
              placeholderTextColor={theme.textSecondary}
              style={[styles.nameInput, { color: theme.text, backgroundColor: theme.backgroundElement, borderColor: theme.borderStrong }]}
            />
          </View>

          <View style={styles.sectionHead}>
            <ThemedText accessibilityRole="header" style={styles.section}>
              {t('routine.exercises')}
            </ThemedText>
            <ThemedText themeColor="textSecondary" style={styles.summary}>
              {summary}
            </ThemedText>
          </View>
          {exercises.length === 0 ? <ThemedText themeColor="textSecondary">{t('routine.empty')}</ThemedText> : null}
          {exercises.map((e, i) => (
            <ExerciseEditorRow
              key={e.id}
              exercise={e}
              index={i}
              count={exercises.length}
              unit={unit}
              open={openId === e.id}
              onToggle={() => setOpenId((o) => (o === e.id ? null : e.id))}
              onChange={(patch) => update(i, patch)}
              onMove={(to) => setExercises((l) => move(l, i, to))}
              onRemove={() => setExercises((l) => l.filter((_, j) => j !== i))}
            />
          ))}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('logger.addExercise')}
            onPress={() => setPicking(true)}
            style={({ pressed }) => [styles.add, { borderColor: theme.borderStrong }, pressed && { backgroundColor: theme.backgroundSelected }]}>
            <ThemedText style={[styles.addText, { color: theme.brand }]}>{t('routine.add')}</ThemedText>
          </Pressable>

          <View style={styles.field}>
            <ThemedText themeColor="textSecondary" style={styles.label}>
              {t('routine.notes')}
            </ThemedText>
            <TextInput
              accessibilityLabel={t('routine.notes')}
              value={notes}
              onChangeText={setNotes}
              multiline
              maxLength={2000}
              style={[styles.input, styles.notes, { color: theme.text, backgroundColor: theme.backgroundElement, borderColor: theme.border }]}
            />
          </View>

          {existing ? (
            <View style={styles.row}>
              <View style={styles.flex}>
                <PressableButton
                  variant="ghost"
                  label={t(existing.archived ? 'routine.unarchive' : 'routine.archive')}
                  onPress={() =>
                    existing.archived
                      ? (repos.routines.setArchived(existing.id, false), router.back())
                      : confirmDestructive(t('routine.archiveTitle'), t('routine.archiveBody'), t('routine.archive'), () => {
                          repos.routines.setArchived(existing.id, true);
                          router.back();
                        }, t('menu.cancel'))
                  }
                />
              </View>
              <View style={styles.flex}>
                <PressableButton
                  variant="ghost"
                  label={t('routine.delete')}
                  onPress={() =>
                    confirmDestructive(t('routine.deleteTitle'), t('routine.deleteBody'), t('routine.deleteConfirm'), () => {
                      repos.routines.delete(existing.id);
                      router.back();
                    }, t('menu.cancel'))
                  }
                />
              </View>
            </View>
          ) : null}
        </ScrollView>
        {saved ? <SavedToast /> : null}
        <View style={[styles.footer, { backgroundColor: theme.background, borderTopColor: theme.border }]}>
          <FormMessage text={error} />
          <PressableButton size="lg" label={t('routine.saveRoutine')} onPress={save} disabled={saved} testID="routine-save" />
        </View>
      </SafeAreaView>
      <ExercisePicker visible={picking} onClose={() => setPicking(false)} onSelect={addExercise} />
    </ThemedView>
  );
}

/** HANDOFF §3 ExerciseEditorRow: name, "reps · rest", − N + sets, remove. Tapping the name opens targets, rest, load type and order. */
function ExerciseEditorRow({
  exercise: e,
  index,
  count,
  unit,
  open,
  onToggle,
  onChange,
  onMove,
  onRemove,
}: {
  exercise: DraftExercise;
  index: number;
  count: number;
  unit: WeightUnit;
  open: boolean;
  onToggle: () => void;
  onChange: (patch: Partial<DraftExercise>) => void;
  onMove: (to: number) => void;
  onRemove: () => void;
}) {
  const t = useT();
  const theme = useTheme();
  const n = e.sets.length;
  const setSet = (id: string, patch: Partial<DraftSet>) => onChange({ sets: e.sets.map((x) => (x.id === id ? { ...x, ...patch } : x)) });
  const addSet = () => {
    const last = e.sets.at(-1);
    onChange({ sets: [...e.sets, { id: randomUUID(), reps: last?.reps ?? '', load: last?.load ?? '' }] });
  };
  const stepStyle = [styles.step, { borderColor: theme.border, backgroundColor: theme.background }];
  const inputStyle = [styles.input, styles.setInput, { color: theme.text, backgroundColor: theme.background, borderColor: theme.border }];

  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: open ? theme.brand : theme.border }]}>
      <View style={styles.cardRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={e.exerciseName}
          accessibilityHint={t('routine.detailsHint')}
          accessibilityState={{ expanded: open }}
          onPress={onToggle}
          style={styles.nameCol}>
          <ThemedText style={styles.exName} numberOfLines={2}>
            {e.exerciseName}
          </ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.meta}>
            {exerciseMeta(e, t)}
          </ThemedText>
        </Pressable>
        <View style={styles.stepper}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('routine.lessSet', { name: e.exerciseName })}
            accessibilityState={{ disabled: n <= 1 }}
            disabled={n <= 1}
            onPress={() => onChange({ sets: e.sets.slice(0, -1) })}
            style={[stepStyle, n <= 1 && styles.disabled]}>
            <Icon name="minus" size={18} strokeWidth={3} color={theme.text} />
          </Pressable>
          <ThemedText style={styles.count} accessibilityLabel={t('common.sets', { count: n })}>
            {n}
          </ThemedText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('routine.moreSet', { name: e.exerciseName })}
            accessibilityState={{ disabled: n >= MAX_SETS }}
            disabled={n >= MAX_SETS}
            onPress={addSet}
            style={[stepStyle, n >= MAX_SETS && styles.disabled]}>
            <Icon name="plus" size={18} strokeWidth={3} color={theme.text} />
          </Pressable>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={t('routine.remove', { name: e.exerciseName })} onPress={onRemove} style={styles.remove}>
          <Icon name="close" size={18} strokeWidth={2.6} color={theme.textSecondary} />
        </Pressable>
      </View>
      {open ? (
        <View style={styles.details}>
          <SegmentedControl
            accessibilityLabel={t('routine.loadMode')}
            options={LOAD_MODES.map((m) => ({ value: m, label: t(`routine.load.${m}` as MessageKey) }))}
            value={e.loadMode}
            onChange={(loadMode) => onChange({ loadMode })}
          />
          <View style={styles.setRow}>
            <ThemedText type="caption" themeColor="textSecondary" style={styles.setLabel}>
              {t('routine.restSeconds')}
            </ThemedText>
            <TextInput
              accessibilityLabel={t('routine.restA11y', { name: e.exerciseName })}
              keyboardType="number-pad"
              placeholder={t('routine.secondsShort')}
              placeholderTextColor={theme.textSecondary}
              value={e.rest}
              onChangeText={(rest) => onChange({ rest })}
              style={inputStyle}
            />
          </View>
          {e.sets.map((s, j) => (
            <View key={s.id} style={styles.setRow}>
              <ThemedText type="caption" themeColor="textSecondary" style={styles.setLabel}>
                {t('routine.set', { n: j + 1 })}
              </ThemedText>
              <TextInput
                accessibilityLabel={t('routine.setField', { name: e.exerciseName, n: j + 1, field: t('logger.reps') })}
                keyboardType="number-pad"
                placeholder={t('logger.reps')}
                placeholderTextColor={theme.textSecondary}
                value={s.reps}
                onChangeText={(reps) => setSet(s.id, { reps })}
                style={inputStyle}
              />
              {e.loadMode !== 'bodyweight' ? (
                <TextInput
                  accessibilityLabel={t('routine.setField', { name: e.exerciseName, n: j + 1, field: loadLabel(e.loadMode, unit, t) })}
                  keyboardType="decimal-pad"
                  placeholder={unit}
                  placeholderTextColor={theme.textSecondary}
                  value={s.load}
                  onChangeText={(load) => setSet(s.id, { load })}
                  style={inputStyle}
                />
              ) : null}
            </View>
          ))}
          <View style={styles.row}>
            <View style={styles.flex}>
              <PressableButton
                variant="secondary"
                label={t('routine.moveUp')}
                accessibilityLabel={t('routine.moveUpA11y', { name: e.exerciseName })}
                disabled={index === 0}
                onPress={() => onMove(index - 1)}
              />
            </View>
            <View style={styles.flex}>
              <PressableButton
                variant="secondary"
                label={t('routine.moveDown')}
                accessibilityLabel={t('routine.moveDownA11y', { name: e.exerciseName })}
                disabled={index === count - 1}
                onPress={() => onMove(index + 1)}
              />
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** HANDOFF §3 Toast: `toast` surface with the celebrating pet at 52 px. */
function SavedToast() {
  const t = useT();
  const theme = useTheme();
  const team = useTeam();
  const level = useLocalQuery((r) => r.rewardCache.get(), [])?.level ?? 1;
  const entering = useEntering('rise', 0);
  return (
    <Animated.View entering={entering} accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.toast, { backgroundColor: theme.toast }]}>
      <PetCharacter who={team.pet} stage={petStageForLevel(level)} mood="celebrating" size={52} />
      <ThemedText style={[styles.toastText, { color: theme.onToast }]}>{t('routine.saved')}</ThemedText>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { gap: 14, padding: spacing.screenPhone, paddingTop: 16, paddingBottom: 32, width: '100%', maxWidth: 560, alignSelf: 'center' },
  headerButton: { minHeight: minTouchTarget, justifyContent: 'center', paddingHorizontal: 8 },
  headerText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 15, lineHeight: 20 },
  headerSave: { fontFamily: 'Nunito_900Black' },
  field: { gap: 6 },
  label: { fontFamily: 'Nunito_800ExtraBold', fontSize: 13, lineHeight: 18 },
  nameInput: { height: 52, paddingHorizontal: 14, borderRadius: 14, borderWidth, fontFamily: 'Nunito_900Black', fontSize: 20 },
  input: { minHeight: minTouchTarget, borderRadius: 12, borderWidth, paddingHorizontal: 12, fontFamily: 'Nunito_700Bold', fontSize: 16 },
  notes: { minHeight: 72, paddingTop: 10, textAlignVertical: 'top' },
  sectionHead: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', columnGap: 12 },
  section: { fontFamily: 'Nunito_900Black', fontSize: 18, lineHeight: 24 },
  summary: { fontFamily: 'Nunito_700Bold', fontSize: 13, lineHeight: 18, fontVariant: ['tabular-nums'] },
  card: { borderRadius: 18, borderWidth, padding: 10, paddingLeft: 12, gap: 10 },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  nameCol: { flex: 1, minWidth: 0, minHeight: minTouchTarget, justifyContent: 'center' },
  exName: { fontFamily: 'Nunito_900Black', fontSize: 15, lineHeight: 20 },
  meta: { fontFamily: 'Nunito_700Bold', fontSize: 12, lineHeight: 16 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  step: { width: minTouchTarget, height: minTouchTarget, borderRadius: 12, borderWidth, alignItems: 'center', justifyContent: 'center' },
  count: { minWidth: 24, textAlign: 'center', fontFamily: 'Nunito_900Black', fontSize: 17, lineHeight: 22, fontVariant: ['tabular-nums'] },
  remove: { width: minTouchTarget, height: minTouchTarget, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.4 },
  details: { gap: 8 },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  setLabel: { width: 76 },
  setInput: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', gap: 10 },
  add: { height: 52, borderRadius: 16, borderWidth, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  addText: { fontFamily: 'Nunito_900Black', fontSize: 16, lineHeight: 22 },
  footer: { gap: 8, paddingHorizontal: spacing.screenPhone, paddingTop: 12, paddingBottom: 14, borderTopWidth: borderWidth },
  toast: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 100,
    maxWidth: 528,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    paddingLeft: 6,
    paddingRight: 14,
    borderRadius: 18,
  },
  toastText: { flex: 1, fontFamily: 'Nunito_800ExtraBold', fontSize: 15, lineHeight: 20 },
});
