import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { Icon } from '@/components/ui';
import { useEntering } from '@/design/motion';
import { borderWidth } from '@/design/tokens';
import { useTheme } from '@/hooks/use-theme';
import { useLocale, useT } from '@/i18n';

import { addDays, weekStart } from './calc/dates';

export type CalendarDay = { date: string; day: number; inMonth: boolean };
export type CalendarWeek = { weekStart: string; days: CalendarDay[] };

/** Monday-first weeks covering the month of `date` (YYYY-MM-DD), including the neighbouring days that fill each row. */
export function monthWeeks(date: string): CalendarWeek[] {
  const month = date.slice(0, 7);
  const weeks: CalendarWeek[] = [];
  for (let w = weekStart(`${month}-01`); w.slice(0, 7) <= month; w = addDays(w, 7)) {
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = addDays(w, i);
      return { date: d, day: Number(d.slice(8)), inMonth: d.slice(0, 7) === month };
    });
    weeks.push({ weekStart: w, days });
  }
  return weeks;
}

/**
 * Month as week rows separated by 2 px lines (HANDOFF §3 MonthCalendarLines). Untrained days are a bare number,
 * trained days a brand square, today a warm ring, an achieved week a check at the row's end. Days paint with a
 * 60 ms stagger and today pops last; reduced motion shows them at once.
 */
export function MonthCalendarLines({
  date,
  today,
  trained,
  achievedWeeks,
  subtitle,
  badge,
}: {
  /** Any day of the month to show. */
  date: string;
  today: string;
  trained: ReadonlySet<string>;
  achievedWeeks: ReadonlySet<string>;
  /** Line under the month name, e.g. the week's progress. */
  subtitle?: string;
  /** Shown at the right of the month name, e.g. the streak chip. */
  badge?: ReactNode;
}) {
  const t = useT();
  const locale = useLocale();
  const theme = useTheme();
  const weeks = monthWeeks(date);
  const monthName = capitalize(new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(new Date(`${date.slice(0, 7)}-01T00:00:00Z`)));
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'narrow', timeZone: 'UTC' });
  // 2024-01-01 is a Monday.
  const initials = Array.from({ length: 7 }, (_, i) => weekday.format(new Date(Date.UTC(2024, 0, 1 + i))).toUpperCase());
  const trainedInMonth = weeks.flatMap((w) => w.days).filter((d) => d.inMonth && trained.has(d.date));
  const label = [
    t('calendar.label', { month: monthName }),
    trainedInMonth.length ? t('calendar.trainedDays', { days: trainedInMonth.map((d) => d.day).join(', ') }) : t('calendar.none'),
    t('calendar.weeksDone', { count: weeks.filter((w) => achievedWeeks.has(w.weekStart)).length }),
  ].join('. ');

  return (
    <View style={styles.wrap}>
      <View style={styles.top}>
        <View style={styles.titleCol}>
          <ThemedText accessibilityRole="header" style={styles.month}>
            {monthName}
          </ThemedText>
          {subtitle ? (
            <ThemedText themeColor="textSecondary" style={styles.subtitle}>
              {subtitle}
            </ThemedText>
          ) : null}
        </View>
        {badge}
      </View>
      {/* Two-dimensional grid: when the numbers no longer fit (200 % text) it scrolls sideways instead of overlapping. */}
      <ScrollView horizontal contentContainerStyle={styles.gridScroll}>
        <View style={styles.grid}>
          <View style={styles.row} accessible={false}>
            {initials.map((d, i) => (
              <ThemedText key={i} type="caption" themeColor="textSecondary" style={styles.cell} aria-hidden>
                {d}
              </ThemedText>
            ))}
            <View style={styles.checkCol} />
          </View>
          <View accessible accessibilityRole="image" accessibilityLabel={label}>
            {weeks.map((w, wi) => (
              <View key={w.weekStart} style={[styles.row, styles.week, wi < weeks.length - 1 && { borderBottomWidth: borderWidth, borderBottomColor: theme.backgroundSelected }]}>
                {w.days.map((d, di) => (
                  <DayCell key={d.date} day={d} trained={trained.has(d.date)} today={d.date === today} order={wi * 7 + di} last={weeks.length * 7} />
                ))}
                <View style={styles.checkCol}>{achievedWeeks.has(w.weekStart) ? <Icon name="check" size={16} strokeWidth={3.4} color={theme.brand} /> : null}</View>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
      <View style={styles.legend} aria-hidden importantForAccessibility="no-hide-descendants">
        <Legend swatch={<View style={[styles.swatch, { backgroundColor: theme.brand }]} />} text={t('calendar.trained')} />
        <Legend swatch={<View style={[styles.swatch, { borderWidth, borderColor: theme.warm }]} />} text={t('calendar.today')} />
        <Legend swatch={<Icon name="check" size={14} strokeWidth={3.4} color={theme.brand} />} text={t('calendar.weekDone')} />
      </View>
    </View>
  );
}

function DayCell({ day, trained, today, order, last }: { day: CalendarDay; trained: boolean; today: boolean; order: number; last: number }) {
  const theme = useTheme();
  const entering = useEntering(today ? 'pop' : 'card', (today ? last : order) * 60);
  const color = trained ? theme.onBrand : day.inMonth ? theme.text : theme.textMuted;
  return (
    <Animated.View entering={entering} style={styles.cell}>
      <View
        style={[
          styles.day,
          trained && { backgroundColor: theme.brand },
          today && { borderWidth: 2.5, borderColor: theme.warm },
        ]}>
        <ThemedText style={[styles.dayText, { color }]}>{day.day}</ThemedText>
      </View>
    </Animated.View>
  );
}

function Legend({ swatch, text }: { swatch: ReactNode; text: string }) {
  return (
    <View style={styles.legendItem}>
      {swatch}
      <ThemedText themeColor="textSecondary" style={styles.legendText}>
        {text}
      </ThemedText>
    </View>
  );
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  // The month claims a 120 px base, so at 200 % text the badge drops under it instead of breaking the month mid-word.
  top: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, marginBottom: 4 },
  titleCol: { flexGrow: 1, flexShrink: 1, flexBasis: 120, minWidth: 0 },
  month: { fontFamily: 'Nunito_900Black', fontSize: 17, lineHeight: 23 },
  subtitle: { fontFamily: 'Nunito_700Bold', fontSize: 13, lineHeight: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  week: { paddingVertical: 5 },
  gridScroll: { flexGrow: 1 },
  grid: { flexGrow: 1 },
  // 28 px keeps two-digit days apart; below that the grid scrolls (see gridScroll).
  cell: { flex: 1, minWidth: 28, textAlign: 'center', alignItems: 'center' },
  checkCol: { width: 22, alignItems: 'center' },
  day: { alignSelf: 'stretch', height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  dayText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 13, lineHeight: 18, fontVariant: ['tabular-nums'] },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendText: { fontFamily: 'Nunito_700Bold', fontSize: 12, lineHeight: 16 },
  swatch: { width: 12, height: 12, borderRadius: 4 },
});
