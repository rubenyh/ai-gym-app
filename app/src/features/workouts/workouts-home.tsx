import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CoachCharacter, coachName } from '@/components/characters/characters';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Icon, OverflowMenu, PressableButton } from '@/components/ui';
import { useLocalQuery } from '@/db/repositories-context';
import type { RoutineDoc } from '@/domain/contracts';
import type { SyncMeta } from '@/domain/repositories';
import { borderWidth, ledge, minTouchTarget, radii, spacing } from '@/design/tokens';
import { useAccount } from '@/features/account/account-provider';
import { useTeam } from '@/features/account/team';
import { addDays, isoWeekday, localDateIn, weekStart } from '@/features/progress/calc/dates';
import { isQualifyingSession, sessionLocalDate } from '@/features/progress/calc/history';
import { useIsDesktop } from '@/hooks/use-desktop';
import { useTheme } from '@/hooks/use-theme';
import { useLocale, useT, type Locale, type Translate } from '@/i18n';
import { formatPast } from '@/i18n/relative-time';
import { isCoachAvailable } from '@/services/coach-config';

import { routineMinutes, SyncBadge } from './common';
import { useStartSession } from './start-session';

/** Recent history is enough for this week's strip and "last done" on each routine. */
const RECENT = 60;

/** "today", "2 days ago", "3 weeks ago" from local dates (YYYY-MM-DD). */
export function lastDone(date: string, today: string, locale: Locale): string {
  const days = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 86_400_000);
  return days < 14 ? formatPast(days, 'day', locale) : formatPast(Math.floor(days / 7), 'week', locale);
}

type ListedRoutine = RoutineDoc & SyncMeta;

/** Entrenar tab: create a routine, the active program's week, saved routines and the coach's offer (design "Rutinas"). */
export function WorkoutsHome() {
  const t = useT();
  const locale = useLocale();
  const theme = useTheme();
  const team = useTeam();
  const desktop = useIsDesktop();
  const start = useStartSession();
  const { state } = useAccount();
  const timezone = state.kind === 'ready' ? state.account.settings.timezone : 'UTC';
  const today = localDateIn(new Date(), timezone);
  const [showArchived, setShowArchived] = useState(false);
  const data = useLocalQuery(
    (r) => ({
      program: r.programs.active(),
      programs: r.programs.list(),
      routines: r.routines.list({ includeArchived: true }),
      recent: r.sessions.history({ limit: RECENT }),
    }),
    [],
  );
  const trainedDays = useMemo(
    () => new Set(data.recent.filter(isQualifyingSession).map(sessionLocalDate).filter((d): d is string => !!d)),
    [data.recent],
  );
  const lastByRoutine = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of data.recent) {
      const d = sessionLocalDate(s);
      if (s.routineId && d && !m.has(s.routineId)) m.set(s.routineId, d);
    }
    return m;
  }, [data.recent]);
  const active = data.routines.filter((r) => !r.archived);
  const routines = showArchived ? data.routines : active;
  const todayRoutineId = data.program?.days.find((d) => d.weekday === isoWeekday(today))?.routineId ?? null;
  const goEdit = (id: string) => router.push({ pathname: '/training/routine/[id]', params: { id } });
  // The coach suggestion opens the Coach tab, which this build may not offer (D-39).
  const coachCard = isCoachAvailable() ? (
    <View style={[styles.coach, desktop && styles.coachDesktop, { borderColor: theme.borderStrong }]}>
      <CoachCharacter who={team.coach} mood="thinking" size={desktop ? 90 : 60} />
      <ThemedText style={styles.coachText}>{t('workouts.askCoach', { coach: coachName(team.coach) })}</ThemedText>
      <Pressable accessibilityRole="link" onPress={() => router.navigate('/coach')} style={styles.ask}>
        <ThemedText style={[styles.askText, { color: theme.brand }]}>{t('workouts.ask')}</ThemedText>
      </Pressable>
    </View>
  ) : null;

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['top', 'left', 'right']}>
        <ScrollView contentContainerStyle={desktop ? styles.contentDesktop : styles.content}>
          <View style={styles.header}>
            <ThemedText accessibilityRole="header" style={[styles.title, desktop && styles.titleDesktop]}>
              {t('workouts.title')}
            </ThemedText>
            {desktop ? (
              <View style={styles.headerActions}>
                <LinkChip label={t('workouts.history')} onPress={() => router.push('/training/history')} />
                <LinkChip label={t('workouts.catalog')} onPress={() => router.push('/training/catalog')} />
                <PressableButton variant="secondary" label={t('workouts.freeWorkout')} onPress={() => start()} />
              </View>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('workouts.createRoutine')}
              onPress={() => goEdit('new')}
              style={[styles.create, { backgroundColor: theme.brand, borderBottomColor: theme.brandDeep }]}>
              <Icon name="plus" size={18} strokeWidth={3} color={theme.onBrand} />
              <ThemedText style={[styles.createText, { color: theme.onBrand }]}>{t('workouts.createRoutine')}</ThemedText>
            </Pressable>
          </View>

          {desktop ? null : (
            <>
              <PressableButton variant="secondary" label={t('home.startEmpty')} onPress={() => start()} />
              <View style={styles.links}>
                <LinkChip label={t('workouts.history')} onPress={() => router.push('/training/history')} />
                <LinkChip label={t('workouts.catalog')} onPress={() => router.push('/training/catalog')} />
              </View>
            </>
          )}

          <View style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
            <View style={styles.programHeader}>
              <View style={styles.flexText}>
                <ThemedText style={styles.programName}>
                  {data.program ? t('workouts.program', { name: data.program.name }) : t('home.noProgram')}
                </ThemedText>
                {data.program ? <SyncBadge meta={data.program} /> : null}
              </View>
              <OverflowMenu
                accessibilityLabel={t('workouts.programOptions')}
                items={[
                  ...data.programs.map((p) => ({
                    label: t('workouts.editProgram', { name: p.name }),
                    onPress: () => router.push({ pathname: '/training/program', params: { id: p.id } }),
                  })),
                  { label: t('workouts.newProgram'), onPress: () => router.push('/training/program') },
                ]}
              />
            </View>
            {data.program ? (
              <WeekStrip today={today} trained={trainedDays} plan={data.program.days} routines={data.routines} t={t} locale={locale} wide={desktop} />
            ) : (
              <ThemedText type="small" themeColor="textSecondary">
                {t('workouts.noProgramHint')}
              </ThemedText>
            )}
          </View>

          <View style={styles.sectionHeader}>
            <ThemedText accessibilityRole="header" style={styles.section}>
              {t('workouts.myRoutines')}
            </ThemedText>
            <ThemedText themeColor="textSecondary" style={styles.meta}>
              {t('workouts.saved', { count: active.length })}
            </ThemedText>
          </View>
          {routines.length === 0 ? (
            <ThemedText themeColor="textSecondary">{t('workouts.noRoutines')}</ThemedText>
          ) : desktop ? (
            <View style={styles.grid}>
              {routines.map((r) => (
                <View key={r.id} style={styles.gridCell}>
                  <RoutineCard
                    routine={r}
                    today={r.id === todayRoutineId}
                    last={lastByRoutine.has(r.id) ? lastDone(lastByRoutine.get(r.id)!, today, locale) : null}
                    onStart={() => start(r.id)}
                    onEdit={() => goEdit(r.id)}
                    wide
                  />
                </View>
              ))}
              {coachCard ? <View style={styles.gridCell}>{coachCard}</View> : null}
            </View>
          ) : (
            routines.map((r) => (
              <RoutineCard
                key={r.id}
                routine={r}
                today={r.id === todayRoutineId}
                last={lastByRoutine.has(r.id) ? lastDone(lastByRoutine.get(r.id)!, today, locale) : null}
                onStart={() => start(r.id)}
                onEdit={() => goEdit(r.id)}
              />
            ))
          )}
          {data.routines.length > active.length ? (
            <LinkChip label={showArchived ? t('workouts.hideArchived') : t('workouts.showArchived')} onPress={() => setShowArchived((v) => !v)} />
          ) : null}

          {desktop && routines.length ? null : coachCard}
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

function LinkChip({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={[styles.chip, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      <ThemedText style={styles.chipText}>{label}</ThemedText>
    </Pressable>
  );
}

/** HANDOFF §3 WeekStrip: 7 days; trained = brand, today = ring, rest = neutral. Read-only; routines start from their cards. */
function WeekStrip({
  today,
  trained,
  plan,
  routines,
  t,
  locale,
  wide = false,
}: {
  today: string;
  trained: ReadonlySet<string>;
  plan: { weekday: number; routineId: string }[];
  routines: RoutineDoc[];
  t: Translate;
  locale: Locale;
  /** Desktop: one tile per day with the weekday and the routine name. */
  wide?: boolean;
}) {
  const theme = useTheme();
  const monday = weekStart(today);
  const narrow = new Intl.DateTimeFormat(locale, { weekday: 'narrow', timeZone: 'UTC' });
  const long = new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' });
  const names = new Map(routines.map((r) => [r.id, r.name]));
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i);
    const routineId = plan.find((d) => d.weekday === i + 1)?.routineId;
    const name = routineId ? (names.get(routineId) ?? '') : null;
    const at = new Date(`${date}T00:00:00Z`);
    return { date, letter: narrow.format(at).toUpperCase(), dayName: long.format(at), name, done: trained.has(date), isToday: date === today };
  });
  const label = days
    .map((d) => [d.dayName, d.name || t('workouts.rest'), d.done ? t('workouts.done') : null, d.isToday ? t('workouts.today') : null].filter(Boolean).join(', '))
    .join('; ');
  const short = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' });
  if (wide)
    return (
      <View accessible accessibilityRole="image" accessibilityLabel={label} style={styles.wideStrip}>
        {days.map((d) => (
          <View
            key={d.date}
            style={[
              styles.wideDay,
              { backgroundColor: d.done ? theme.brand : d.name ? theme.brandSoft : theme.backgroundSelected },
              d.isToday && { borderColor: theme.warm },
            ]}>
            <ThemedText style={[styles.wideDayName, { color: d.done ? theme.onBrand : theme.textSecondary }]}>
              {capitalize(short.format(new Date(`${d.date}T00:00:00Z`)).replace('.', ''))}
            </ThemedText>
            <ThemedText style={[styles.wideRoutine, { color: d.done ? theme.onBrand : d.name ? theme.brand : theme.textSecondary }]} numberOfLines={2}>
              {d.name || t('workouts.restDay')}
            </ThemedText>
          </View>
        ))}
      </View>
    );
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={styles.strip}>
      {days.map((d) => (
        <View key={d.date} style={styles.stripDay}>
          <ThemedText type="caption" themeColor="textSecondary">
            {d.letter}
          </ThemedText>
          <View
            style={[
              styles.stripBox,
              {
                backgroundColor: d.done ? theme.brand : d.isToday ? theme.brandSoft : 'transparent',
                borderColor: d.done || d.isToday ? theme.brand : theme.backgroundSelected,
              },
            ]}>
            <ThemedText style={[styles.stripText, { color: d.done ? theme.onBrand : d.name ? theme.brand : theme.textSecondary }]}>
              {d.name ? d.name.charAt(0).toUpperCase() : '–'}
            </ThemedText>
          </View>
        </View>
      ))}
    </View>
  );
}

/** HANDOFF §3 RoutineCard: initial, name, meta and a start button; today's routine is outlined in brand. */
function RoutineCard({
  routine,
  today,
  last,
  onStart,
  onEdit,
  wide = false,
}: {
  routine: ListedRoutine;
  today: boolean;
  last: string | null;
  onStart: () => void;
  onEdit: () => void;
  /** Desktop grid card: exercise list and "Empezar" / "Editar" buttons. */
  wide?: boolean;
}) {
  const t = useT();
  const theme = useTheme();
  const meta = [
    t('workouts.exercises', { count: routine.exercises.length }),
    t('workouts.minutes', { minutes: routineMinutes(routine) }),
    routine.archived ? t('workouts.archived') : last,
  ]
    .filter(Boolean)
    .join(' · ');
  if (wide)
    return (
      <View style={[styles.wideCard, { backgroundColor: theme.backgroundElement, borderColor: today ? theme.brand : theme.border }]}>
        <View style={styles.routineBody}>
          <View style={[styles.initial, { backgroundColor: today ? theme.brand : theme.brandSoft }]}>
            <ThemedText style={[styles.initialText, { color: today ? theme.onBrand : theme.brand }]}>{routine.name.charAt(0).toUpperCase()}</ThemedText>
          </View>
          <View style={styles.flexText}>
            <View style={styles.nameRow}>
              <ThemedText style={styles.wideName}>{routine.name}</ThemedText>
              {today ? (
                <ThemedText type="caption" style={[styles.todayChip, { backgroundColor: theme.brandSoft, color: theme.brand }]}>
                  {t('workouts.today')}
                </ThemedText>
              ) : null}
            </View>
            <ThemedText themeColor="textSecondary" style={styles.meta}>
              {meta}
            </ThemedText>
            <SyncBadge meta={routine} />
          </View>
        </View>
        <ThemedText themeColor="textSecondary" style={styles.exerciseList} numberOfLines={3}>
          {routine.exercises.map((e) => e.exerciseName).join(', ')}
        </ThemedText>
        <View style={styles.flex} />
        <View style={styles.wideActions}>
          {routine.archived ? null : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('home.startRoutine', { name: routine.name })}
              onPress={onStart}
              style={[styles.wideStart, { backgroundColor: today ? theme.brand : theme.backgroundSelected }]}>
              <ThemedText style={[styles.wideStartText, { color: today ? theme.onBrand : theme.text }]}>{t('workouts.start')}</ThemedText>
            </Pressable>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('workouts.edit', { name: routine.name })}
            onPress={onEdit}
            style={[styles.wideEdit, { borderColor: theme.border }]}>
            <ThemedText style={styles.wideEditText}>{t('workouts.editShort')}</ThemedText>
          </Pressable>
        </View>
      </View>
    );
  return (
    <View style={[styles.routine, { backgroundColor: theme.backgroundElement, borderColor: today ? theme.brand : theme.border }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('workouts.edit', { name: routine.name })}. ${meta}`}
        onPress={onEdit}
        style={styles.routineBody}>
        <View style={[styles.initial, { backgroundColor: today ? theme.brand : theme.brandSoft }]}>
          <ThemedText style={[styles.initialText, { color: today ? theme.onBrand : theme.brand }]}>{routine.name.charAt(0).toUpperCase()}</ThemedText>
        </View>
        <View style={styles.flexText}>
          <View style={styles.nameRow}>
            <ThemedText style={styles.routineName}>{routine.name}</ThemedText>
            {today ? (
              <ThemedText type="caption" style={[styles.todayChip, { backgroundColor: theme.brandSoft, color: theme.brand }]}>
                {t('workouts.today')}
              </ThemedText>
            ) : null}
          </View>
          <ThemedText themeColor="textSecondary" style={styles.meta}>
            {meta}
          </ThemedText>
          <SyncBadge meta={routine} />
        </View>
      </Pressable>
      {routine.archived ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('home.startRoutine', { name: routine.name })}
          onPress={onStart}
          style={[styles.play, { backgroundColor: today ? theme.brand : theme.backgroundSelected }]}>
          <Icon name="play" size={18} color={today ? theme.onBrand : theme.text} fill={today ? theme.onBrand : theme.text} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  flexText: { flex: 1, minWidth: 0, gap: 2 },
  content: { gap: 14, padding: spacing.screenPhone, paddingTop: 18, paddingBottom: 128, width: '100%', maxWidth: 720, alignSelf: 'center' },
  contentDesktop: { gap: 22, paddingHorizontal: spacing.screenDesktop, paddingTop: 36, paddingBottom: 128 },
  titleDesktop: { fontSize: 36, lineHeight: 44, flexGrow: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  wideStrip: { flexDirection: 'row', gap: 10 },
  wideDay: { flex: 1, minWidth: 0, gap: 4, padding: 12, borderRadius: 16, borderWidth: 2.5, borderColor: 'transparent' },
  wideDayName: { fontFamily: 'Nunito_800ExtraBold', fontSize: 13, lineHeight: 18 },
  wideRoutine: { fontFamily: 'Nunito_900Black', fontSize: 15, lineHeight: 20 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 18 },
  // Three columns: (100% - 2 gaps) / 3, as a percentage that leaves room for the gaps.
  gridCell: { flexBasis: '31%', flexGrow: 1, maxWidth: '32.4%', minWidth: 0 },
  wideCard: { flex: 1, gap: 10, paddingVertical: 18, paddingHorizontal: 20, borderRadius: 22, borderWidth },
  wideName: { fontFamily: 'Nunito_900Black', fontSize: 18, lineHeight: 24, flexShrink: 1 },
  exerciseList: { fontFamily: 'Nunito_600SemiBold', fontSize: 14, lineHeight: 21 },
  wideActions: { flexDirection: 'row', gap: 10 },
  wideStart: { flex: 1, minHeight: minTouchTarget, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  wideStartText: { fontFamily: 'Nunito_900Black', fontSize: 15, lineHeight: 20 },
  wideEdit: { minHeight: minTouchTarget, paddingHorizontal: 16, borderRadius: 14, borderWidth, alignItems: 'center', justifyContent: 'center' },
  wideEditText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 15, lineHeight: 20 },
  coachDesktop: { flex: 1, paddingVertical: 12, paddingLeft: 6, paddingRight: 18, borderRadius: 22 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  title: { fontFamily: 'Nunito_900Black', fontSize: 28, lineHeight: 34, flexShrink: 1 },
  create: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: minTouchTarget, paddingHorizontal: 14, borderRadius: 14, borderBottomWidth: ledge - 1 },
  createText: { fontFamily: 'Nunito_900Black', fontSize: 15, lineHeight: 20 },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  chip: { minHeight: minTouchTarget, paddingHorizontal: 14, borderRadius: radii.pill, borderWidth, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' },
  chipText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 14, lineHeight: 20 },
  card: { gap: 12, padding: 14, borderRadius: 22, borderWidth },
  programHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  programName: { fontFamily: 'Nunito_900Black', fontSize: 16, lineHeight: 22 },
  strip: { flexDirection: 'row', gap: 6 },
  stripDay: { flex: 1, alignItems: 'center', gap: 4 },
  stripBox: { width: '100%', maxWidth: 38, aspectRatio: 1, borderRadius: 12, borderWidth, alignItems: 'center', justifyContent: 'center' },
  stripText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 14, lineHeight: 20 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  section: { fontFamily: 'Nunito_900Black', fontSize: 20, lineHeight: 26 },
  meta: { fontFamily: 'Nunito_700Bold', fontSize: 13, lineHeight: 18 },
  routine: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingLeft: 14, paddingRight: 12, borderRadius: 20, borderWidth },
  routineBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: minTouchTarget },
  initial: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  initialText: { fontFamily: 'Nunito_900Black', fontSize: 18, lineHeight: 24 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  routineName: { fontFamily: 'Nunito_900Black', fontSize: 16, lineHeight: 22, flexShrink: 1 },
  todayChip: { paddingVertical: 2, paddingHorizontal: 7, borderRadius: radii.pill, overflow: 'hidden' },
  play: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  coach: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingLeft: 4, paddingRight: 12, borderRadius: 20, borderWidth, borderStyle: 'dashed' },
  coachText: { flex: 1, fontFamily: 'Nunito_700Bold', fontSize: 14, lineHeight: 20 },
  ask: { minHeight: minTouchTarget, minWidth: minTouchTarget, alignItems: 'center', justifyContent: 'center' },
  askText: { fontFamily: 'Nunito_900Black', fontSize: 14, lineHeight: 20 },
});

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
