import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PetCharacter, petName, petStageName } from '@/components/characters/characters';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Icon } from '@/components/ui';
import { useLocalQuery } from '@/db/repositories-context';
import { borderWidth, minTouchTarget, spacing } from '@/design/tokens';
import { formatVolume, formatWeight, type WeightUnit } from '@/domain/units';
import { useTeam } from '@/features/account/team';
import { useIsDesktop } from '@/hooks/use-desktop';
import { useTheme } from '@/hooks/use-theme';
import { useLocale, useT, type Locale, type Translate } from '@/i18n';

import { bestSetSeries, petStageProgress, recentWeeks } from './calc/charts';
import { weeklyConsistency, weekStreak } from './calc/consistency';
import { weekStart } from './calc/dates';
import { completedHistory, sessionLocalDate } from './calc/history';
import { computeRecords, type ExerciseRecords } from './calc/records';
import { exerciseTrend, performedExercises } from './calc/trends';
import { sessionVolume } from './calc/volume';
import { BestSetChart, ConsistencyChart } from './progress-charts';
import { useProgressData } from './use-progress-data';

/**
 * Progreso (HANDOFF "Progreso", PROGRESS-01): the pet and its next stage, weekly consistency against the goal, the best
 * set of one exercise over time, personal records, volume, and links to private body weight and the full history.
 */
export function ProgressScreen() {
  const t = useT();
  const locale = useLocale();
  const theme = useTheme();
  const team = useTeam();
  const desktop = useIsDesktop();
  const weekCount = desktop ? 12 : 8;
  const { sessions, goals, unit, today, summary, progression: p } = useProgressData();
  const history = useMemo(() => completedHistory(sessions), [sessions]);
  const exercises = useMemo(() => performedExercises(history), [history]);
  const records = useMemo(() => computeRecords(history), [history]);
  const allWeeks = useMemo(() => weeklyConsistency(history, goals, today), [history, goals, today]);
  const weeks = recentWeeks(allWeeks, weekCount);
  const streak = weekStreak(allWeeks);
  const [selected, setSelected] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const exercise = exercises.find((e) => e.key === selected) ?? exercises[0];
  const trend = useMemo(() => (exercise ? exerciseTrend(history, exercise.key) : null), [history, exercise]);
  const latestWeight = useLocalQuery((r) => [...r.bodyWeight.list()].sort((a, b) => b.measuredAt.localeCompare(a.measuredAt))[0] ?? null, []);

  const thisWeek = weekStart(today);
  const weekVolume = history.filter((s) => weekStart(sessionLocalDate(s) ?? '1970-01-01') === thisWeek).reduce((n, s) => n + sessionVolume(s), 0);
  const allVolume = history.reduce((n, s) => n + sessionVolume(s), 0);

  const badges = summary?.badges.length ?? 0;
  const stage = petStageProgress(p.totalXp, p.petStage);
  const stageName = (s: number) => petStageName(team.pet, s, t);
  const goal = weeks[weeks.length - 1]?.targetDays ?? 0;
  const series = trend ? bestSetSeries(trend.points) : null;
  const show = (v: number) => (series?.by === 'load' ? formatWeight(v, unit) : t('progress.reps', { count: v }));
  const showShort = (v: number) => (series?.by === 'load' ? formatWeight(v, unit, false) : String(v));
  const card = [styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.border }];
  const list = [styles.list, { backgroundColor: theme.backgroundElement, borderColor: theme.border }];
  const divider = { borderTopColor: theme.backgroundSelected };

  const titleRow = (
    <View style={styles.titleRow}>
      <ThemedText accessibilityRole="header" style={styles.title}>
        {t('progress.title')}
      </ThemedText>
      <Pressable accessibilityRole="link" onPress={() => router.push('/insights/achievements')} style={styles.link}>
        <Icon name="medal" size={18} color={theme.brand} strokeWidth={2.4} />
        <ThemedText style={[styles.linkText, { color: theme.brand }]}>
          {badges ? t('progress.achievementsCount', { count: badges }) : t('progress.achievements')}
        </ThemedText>
      </Pressable>
    </View>
  );
  const petCard = (
    <View style={[styles.pet, desktop && styles.petDesktop, { backgroundColor: theme.brandSoft }, desktop && styles.cell]}>
      <PetCharacter who={team.pet} stage={p.petStage} mood="happy" size={desktop ? 130 : 96} />
      <View style={styles.petText}>
        <ThemedText style={styles.petTitle}>
          {t('progress.petLine', { pet: petName(team.pet), stage: stageName(p.petStage), level: p.level })}
        </ThemedText>
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={stage.next ? t('progress.toStage', { stage: stageName(stage.next.stage) }) : t('progress.finalStage')}
          accessibilityValue={{ min: 0, max: 100, now: Math.round(stage.fraction * 100) }}
          style={[styles.track, { backgroundColor: theme.track }]}>
          <View style={[styles.fill, { width: `${stage.fraction * 100}%`, backgroundColor: theme.brand }]} />
        </View>
        <ThemedText themeColor="textSecondary" style={styles.small}>
          {stage.next ? t('progress.nextStage', { stage: stageName(stage.next.stage), level: stage.next.level }) : t('progress.finalStage')}
        </ThemedText>
        {p.pendingXp > 0 || !p.confirmed ? (
          <ThemedText themeColor="textSecondary" style={styles.small}>
            {p.pendingXp > 0 ? t('progress.pendingXp', { xp: p.pendingXp }) : t('home.unconfirmed')}
          </ThemedText>
        ) : null}
      </View>
    </View>
  );
  const consistencyCard = (
    <View style={card}>
      <View style={styles.cardHead}>
        <ThemedText accessibilityRole="header" style={styles.label}>
          {t('progress.consistency', { weeks: weekCount })}
        </ThemedText>
        {streak > 0 ? <ThemedText style={[styles.streak, { color: theme.brand }]}>{t('progress.streak', { count: streak })}</ThemedText> : null}
      </View>
      {weeks.length ? (
        <>
          <ConsistencyChart
            weeks={weeks}
            slots={weekCount}
            goalLabel={t('progress.goal', { days: goal })}
            label={t('progress.consistencyLabel', {
              days: weeks.map((w) => w.days).join(', '),
              met: weeks.filter((w) => w.achieved).length,
              total: weeks.length,
            })}
          />
          <ThemedText themeColor="textSecondary" style={styles.note}>
            {t('progress.consistencyNote')}
          </ThemedText>
        </>
      ) : (
        <ThemedText themeColor="textSecondary" style={styles.note}>
          {t('progress.noGoal')}
        </ThemedText>
      )}
    </View>
  );
  const bestSetCard = (
    <View style={card}>
      {exercise && series && series.points.length ? (
        <>
          <View style={styles.cardHead}>
            <View style={styles.flexShrink}>
              <ThemedText style={styles.label}>{t('progress.bestSet', { exercise: exercise.name })}</ThemedText>
              <ThemedText style={styles.big}>
                {show(series.points[series.points.length - 1].value)}
                {series.delta > 0 ? (
                  <ThemedText style={[styles.delta, { color: theme.brand }]}>
                    {'  '}
                    {t('progress.delta', { delta: showShort(series.delta), weeks: series.weeks })}
                  </ThemedText>
                ) : null}
              </ThemedText>
            </View>
            {exercises.length > 1 && !desktop ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('progress.changeExercise')}
                accessibilityState={{ expanded: picking }}
                onPress={() => setPicking((v) => !v)}
                style={[styles.change, { borderColor: theme.border, backgroundColor: theme.background }]}>
                <ThemedText style={styles.changeText}>{picking ? t('progress.done') : t('progress.change')}</ThemedText>
              </Pressable>
            ) : null}
          </View>
          {(picking || desktop) && exercises.length > 1 ? (
            <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={t('progress.changeExercise')}>
              {exercises.map((e) => {
                const on = e.key === exercise.key;
                return (
                  <Pressable
                    key={e.key}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    onPress={() => {
                      setSelected(e.key);
                      setPicking(false);
                    }}
                    style={[styles.chip, { borderColor: on ? theme.brand : theme.border, backgroundColor: on ? theme.brandSofter : theme.background }]}>
                    <ThemedText style={[styles.chipText, on && { color: theme.brand }]}>{e.name}</ThemedText>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          <BestSetChart
            values={series.points.map((x) => x.value)}
            formatValue={showShort}
            label={t('progress.bestSetLabel', { exercise: exercise.name, values: series.points.map((x) => show(x.value)).join(', ') })}
          />
          {series.points.length < 2 ? (
            <ThemedText themeColor="textSecondary" style={styles.note}>
              {t('progress.needTwo')}
            </ThemedText>
          ) : null}
          <Pressable
            accessibilityRole="link"
            onPress={() => router.push({ pathname: '/insights/exercise/[key]', params: { key: exercise.key } })}
            style={styles.rowLink}>
            <ThemedText style={[styles.linkText, { color: theme.brand }]}>{t('progress.exerciseDetail')}</ThemedText>
          </Pressable>
        </>
      ) : (
        <>
          <ThemedText style={styles.label}>{t('progress.bestSetEmptyTitle')}</ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.note}>
            {t('progress.bestSetEmpty')}
          </ThemedText>
        </>
      )}
    </View>
  );
  const recordsCard = (
    <View style={list}>
      <ThemedText accessibilityRole="header" style={[styles.label, styles.listHead]}>
        {t('progress.records')}
      </ThemedText>
      {records.length ? (
        records.map((r) => (
          <View key={`${r.exerciseKey}|${r.loadMode}`} accessible style={[styles.row, divider]}>
            <ThemedText style={[styles.rowText, styles.flexShrink]}>
              {r.loadMode === 'bodyweight' ? t('progress.bodyweightName', { exercise: r.exerciseName }) : r.exerciseName}
            </ThemedText>
            <ThemedText themeColor="textSecondary" style={[styles.rowText, styles.nums]}>
              {recordValue(r, unit, t)}
            </ThemedText>
          </View>
        ))
      ) : (
        <View style={[styles.row, divider]}>
          <ThemedText themeColor="textSecondary" style={styles.note}>
            {t('progress.noRecords')}
          </ThemedText>
        </View>
      )}
    </View>
  );
  const volumeCard = (
    <View style={card}>
      <ThemedText accessibilityRole="header" style={styles.label}>
        {t('progress.volume')}
      </ThemedText>
      <View style={styles.stats}>
        <View style={styles.flexShrink}>
          <ThemedText style={styles.statValue} testID="volume-week">
            {formatVolume(weekVolume, unit)}
          </ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.small}>
            {t('progress.thisWeek')}
          </ThemedText>
        </View>
        <View style={styles.flexShrink}>
          <ThemedText style={styles.statValue}>{formatVolume(allVolume, unit)}</ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.small}>
            {t('progress.allTime')}
          </ThemedText>
        </View>
      </View>
      <ThemedText themeColor="textSecondary" style={styles.note}>
        {t('progress.volumeNote')}
      </ThemedText>
    </View>
  );
  const linksCard = (
    <View style={list}>
      <LinkRow
        title={t('progress.bodyWeight')}
        subtitle={
          latestWeight
            ? t('progress.bodyWeightLatest', { weight: formatWeight(latestWeight.weightGrams, unit), date: shortDate(latestWeight.measuredAt, locale) })
            : t('progress.bodyWeightNone')
        }
        icon="lock"
        onPress={() => router.push('/insights/body-weight')}
      />
      <LinkRow
        title={t('progress.history')}
        subtitle={t('progress.workouts', { count: history.length })}
        icon="calendar"
        onPress={() => router.push('/training/history')}
        divider
      />
    </View>
  );

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['top', 'left', 'right']}>
        <ScrollView contentContainerStyle={desktop ? styles.contentDesktop : styles.content}>
          {titleRow}
          {desktop ? (
            <>
              <View style={styles.gridRow}>
                {petCard}
                <View style={styles.cell2}>{consistencyCard}</View>
              </View>
              <View style={styles.gridRow}>
                <View style={styles.cell2}>{bestSetCard}</View>
                <View style={styles.cell}>{recordsCard}</View>
              </View>
              <View style={styles.gridRow}>
                <View style={styles.cell2}>{volumeCard}</View>
                <View style={styles.cell}>{linksCard}</View>
              </View>
            </>
          ) : (
            <>
              {petCard}
              {consistencyCard}
              {bestSetCard}
              {recordsCard}
              {volumeCard}
              {linksCard}
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

/** "82.5 kg × 8" (heaviest set) or "15 reps" for bodyweight records. */
function recordValue(r: ExerciseRecords, unit: WeightUnit, t: Translate): string {
  if (r.weightPr) return `${formatWeight(r.weightPr.loadGrams, unit)} × ${r.weightPr.reps}`;
  const best = Math.max(0, ...r.repPrs.map((x) => x.reps));
  return best ? t('progress.reps', { count: best }) : '';
}

function shortDate(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' })
    .format(new Date(`${iso.slice(0, 10)}T00:00:00Z`))
    .replace('.', '');
}

function LinkRow({
  title,
  subtitle,
  icon,
  onPress,
  divider = false,
}: {
  title: string;
  subtitle: string;
  icon: 'lock' | 'calendar';
  onPress: () => void;
  divider?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${subtitle}`}
      onPress={onPress}
      style={({ pressed }) => [styles.linkRow, divider && { borderTopWidth: borderWidth, borderTopColor: theme.backgroundSelected }, pressed && styles.pressed]}>
      <Icon name={icon} size={20} color={theme.textSecondary} />
      <View style={styles.flexShrink}>
        <ThemedText style={styles.rowText}>{title}</ThemedText>
        <ThemedText themeColor="textSecondary" style={styles.small}>
          {subtitle}
        </ThemedText>
      </View>
      <View style={styles.chevron}>
        <Icon name="back" size={18} color={theme.textSecondary} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  flexShrink: { flex: 1, minWidth: 0 },
  // Room for the floating ActiveSessionBar above the tab bar.
  content: { paddingHorizontal: spacing.screenPhone, paddingTop: 16, paddingBottom: 128, gap: 12, width: '100%', maxWidth: 620, alignSelf: 'center' },
  contentDesktop: { paddingHorizontal: spacing.screenDesktop, paddingTop: 36, paddingBottom: 128, gap: 20 },
  gridRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 20 },
  cell: { flex: 1, minWidth: 0 },
  cell2: { flex: 2, minWidth: 0 },
  petDesktop: { alignSelf: 'stretch', paddingVertical: 20, paddingHorizontal: 22, borderRadius: 24 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontFamily: 'Nunito_900Black', fontSize: 28, lineHeight: 34 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: minTouchTarget },
  linkText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 14, lineHeight: 20 },
  pet: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingLeft: 6, paddingRight: 14, borderRadius: 22 },
  petText: { flex: 1, minWidth: 0, gap: 6 },
  petTitle: { fontFamily: 'Nunito_900Black', fontSize: 17, lineHeight: 22 },
  track: { height: 10, borderRadius: 999, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 999 },
  small: { fontFamily: 'Nunito_700Bold', fontSize: 13, lineHeight: 18 },
  card: { gap: 8, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 20, borderWidth },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  label: { fontFamily: 'Nunito_800ExtraBold', fontSize: 13, lineHeight: 18 },
  streak: { fontFamily: 'Nunito_900Black', fontSize: 13, lineHeight: 18 },
  note: { fontFamily: 'Nunito_700Bold', fontSize: 12, lineHeight: 17 },
  big: { fontFamily: 'Nunito_900Black', fontSize: 22, lineHeight: 28, fontVariant: ['tabular-nums'] },
  delta: { fontFamily: 'Nunito_800ExtraBold', fontSize: 13, lineHeight: 18 },
  change: { minHeight: minTouchTarget, paddingHorizontal: 12, borderRadius: 12, borderWidth, alignItems: 'center', justifyContent: 'center' },
  changeText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 13, lineHeight: 18 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: minTouchTarget, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 999, borderWidth },
  chipText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 13, lineHeight: 18 },
  rowLink: { minHeight: minTouchTarget, justifyContent: 'center', alignSelf: 'flex-start' },
  list: { paddingVertical: 4, paddingHorizontal: 14, borderRadius: 20, borderWidth },
  listHead: { paddingTop: 10, paddingBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: minTouchTarget, borderTopWidth: borderWidth },
  rowText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 14, lineHeight: 20 },
  nums: { fontVariant: ['tabular-nums'] },
  stats: { flexDirection: 'row', gap: 16 },
  statValue: { fontFamily: 'Nunito_900Black', fontSize: 18, lineHeight: 24, fontVariant: ['tabular-nums'] },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 8 },
  chevron: { transform: [{ rotate: '180deg' }] },
  pressed: { opacity: 0.7 },
});
