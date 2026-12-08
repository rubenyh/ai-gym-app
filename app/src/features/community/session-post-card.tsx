import { Pressable, StyleSheet, View } from 'react-native';

import { PetCharacter } from '@/components/characters/characters';
import { ThemedText } from '@/components/themed-text';
import { Icon } from '@/components/ui';
import { borderWidth, minTouchTarget } from '@/design/tokens';
import type { PostSnapshot } from '@/domain/contracts';
import { formatVolumeValue, formatWeight, volumeUnit, type WeightUnit } from '@/domain/units';
import { useTheme } from '@/hooks/use-theme';
import { useT, type Locale } from '@/i18n';
import { formatPast } from '@/i18n/relative-time';

export type PostCardModel = {
  initials: string;
  author: string;
  /** e.g. "Hoy · 52 min" */
  when: string;
  badge: { label: string; tone: 'private' | 'public' } | null;
  snapshot: PostSnapshot;
  /** The author's pet; only known for your own sessions. */
  pet: { who: number; stage: number } | null;
  own: boolean;
  caption: string | null;
  likes: { count: number; liked: boolean; onToggle: () => void } | null;
  comments: { count: number; onPress: () => void } | null;
  cta: { label: string; onPress: () => void } | null;
  onOpen: () => void;
};

/** Totals from the public snapshot. Volume counts external load × reps only, like the summary. */
export function snapshotStats(snapshot: PostSnapshot) {
  let sets = 0;
  let volumeGramReps = 0;
  for (const e of snapshot.exercises) {
    for (const s of e.sets) {
      sets += 1;
      if (e.loadMode === 'external' && s.loadGrams !== null && s.reps !== null) volumeGramReps += s.loadGrams * s.reps;
    }
  }
  return { sets, volumeGramReps };
}

/** "4 × 82.5 kg" (sets × heaviest load) or "3 × 12" (sets × most reps) when nothing was loaded. */
export function exerciseLine(e: PostSnapshot['exercises'][number], unit: WeightUnit): string {
  const loads = e.sets.map((s) => s.loadGrams).filter((g): g is number => g !== null);
  if (loads.length) return `${e.sets.length} × ${e.loadMode === 'assisted' ? '−' : ''}${formatWeight(Math.max(...loads), unit)}`;
  const reps = e.sets.map((s) => s.reps).filter((r): r is number => r !== null);
  return reps.length ? `${e.sets.length} × ${Math.max(...reps)}` : String(e.sets.length);
}

/** "Hoy", "Ayer", then "Viernes 4 dic" (with the year when it is not this year). Dates are YYYY-MM-DD. */
export function postDay(date: string, today: string, locale: Locale): string {
  const days = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 86_400_000);
  const text =
    days >= 0 && days <= 1
      ? formatPast(days, 'day', locale)
      : new Intl.DateTimeFormat(locale, {
          weekday: 'long',
          day: 'numeric',
          month: 'short',
          ...(date.slice(0, 4) !== today.slice(0, 4) ? { year: 'numeric' } : {}),
          timeZone: 'UTC',
        })
          .format(new Date(`${date}T00:00:00Z`))
          .replace(',', '')
          .replace('.', '');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (parts.length > 1 ? parts[0][0] + parts[1][0] : (parts[0] ?? '?').slice(0, 1)).toUpperCase();
}

/** HANDOFF §3 SessionPostCard: author row with badge, the session block with the author's pet, caption and actions. */
export function SessionPostCard({ model: m, unit }: { model: PostCardModel; unit: WeightUnit }) {
  const t = useT();
  const theme = useTheme();
  const { sets, volumeGramReps } = snapshotStats(m.snapshot);
  const isPrivate = m.badge?.tone === 'private';
  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      <View style={styles.head}>
        <View style={[styles.avatar, { backgroundColor: m.own ? theme.brand : theme.backgroundSelected }]} aria-hidden>
          <ThemedText style={[styles.avatarText, { color: m.own ? theme.onBrand : theme.text }]}>{m.initials}</ThemedText>
        </View>
        <View style={styles.flex}>
          <ThemedText style={styles.author}>{m.author}</ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.when}>
            {m.when}
          </ThemedText>
        </View>
        {m.badge ? (
          <View style={[styles.badge, { backgroundColor: isPrivate ? theme.backgroundSelected : theme.brandSofter }]}>
            <ThemedText style={[styles.badgeText, { color: isPrivate ? theme.textSecondary : theme.brand }]}>{m.badge.label}</ThemedText>
          </View>
        ) : null}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('feed.openLabel', { title: m.snapshot.title, author: m.author })}
        onPress={m.onOpen}
        style={({ pressed }) => [styles.block, { backgroundColor: theme.brandSofter }, pressed && styles.pressed]}>
        <ThemedText style={styles.title}>{m.snapshot.title}</ThemedText>
        <View style={styles.metrics}>
          <Metric value={String(m.snapshot.durationMinutes)} unit={t('summary.minutes')} />
          <Metric value={formatVolumeValue(volumeGramReps, unit)} unit={volumeUnit(unit)} />
          <Metric value={String(sets)} unit={t('feed.setsUnit', { count: sets })} />
        </View>
        <View style={[styles.lines, m.pet && styles.linesWithPet]}>
          {m.snapshot.exercises.slice(0, 3).map((e, i) => (
            <View key={i} style={styles.line}>
              <ThemedText style={[styles.lineText, styles.flex]} numberOfLines={1}>
                {e.exerciseName}
              </ThemedText>
              <ThemedText themeColor="textSecondary" style={[styles.lineText, styles.nums]}>
                {exerciseLine(e, unit)}
              </ThemedText>
            </View>
          ))}
          {m.snapshot.exercises.length > 3 ? (
            <ThemedText themeColor="textSecondary" style={styles.lineText}>
              {t('feed.moreExercises', { count: m.snapshot.exercises.length - 3 })}
            </ThemedText>
          ) : null}
        </View>
        {m.pet ? (
          <View style={styles.pet} aria-hidden importantForAccessibility="no-hide-descendants">
            <PetCharacter who={m.pet.who} stage={m.pet.stage} mood="happy" size={78} />
          </View>
        ) : null}
      </Pressable>

      {m.caption ? <ThemedText style={styles.caption}>{m.caption}</ThemedText> : null}

      <View style={styles.actions}>
        {m.likes ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(m.likes.liked ? 'feed.unlike' : 'feed.like')}
            accessibilityState={{ selected: m.likes.liked }}
            onPress={m.likes.onToggle}
            style={styles.action}>
            <Icon name="heart" size={22} color={m.likes.liked ? theme.like : theme.text} fill={m.likes.liked ? theme.like : 'none'} />
            <ThemedText style={styles.actionText}>{m.likes.count}</ThemedText>
          </Pressable>
        ) : null}
        {m.comments ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('feed.comments', { count: m.comments.count })}
            onPress={m.comments.onPress}
            style={styles.action}>
            <Icon name="comment" size={22} color={theme.text} />
            <ThemedText style={styles.actionText}>{m.comments.count}</ThemedText>
          </Pressable>
        ) : null}
        <View style={styles.flex} />
        {m.cta ? (
          <Pressable accessibilityRole="button" onPress={m.cta.onPress} style={styles.action}>
            <ThemedText style={[styles.actionText, { color: theme.brand }]}>{m.cta.label}</ThemedText>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function Metric({ value, unit }: { value: string; unit: string }) {
  return (
    <ThemedText themeColor="textSecondary" style={styles.metricUnit}>
      <ThemedText style={styles.metricValue}>{value}</ThemedText> {unit}
    </ThemedText>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  card: { gap: 10, padding: 12, borderRadius: 24, borderWidth },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: 'Nunito_900Black', fontSize: 16, lineHeight: 20 },
  author: { fontFamily: 'Nunito_900Black', fontSize: 15, lineHeight: 20 },
  when: { fontFamily: 'Nunito_700Bold', fontSize: 13, lineHeight: 18 },
  badge: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5 },
  badgeText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 12, lineHeight: 16 },
  block: { gap: 10, padding: 14, borderRadius: 18, minHeight: 188, overflow: 'hidden' },
  pressed: { opacity: 0.85 },
  title: { fontFamily: 'Nunito_900Black', fontSize: 22, lineHeight: 27 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16 },
  metricUnit: { fontFamily: 'Nunito_700Bold', fontSize: 13, lineHeight: 24 },
  metricValue: { fontFamily: 'Nunito_900Black', fontSize: 18, lineHeight: 24, fontVariant: ['tabular-nums'] },
  lines: { gap: 4 },
  linesWithPet: { paddingRight: 76 },
  line: { flexDirection: 'row', gap: 8 },
  lineText: { fontFamily: 'Nunito_700Bold', fontSize: 13, lineHeight: 18 },
  nums: { fontVariant: ['tabular-nums'] },
  pet: { position: 'absolute', right: 4, bottom: 2 },
  caption: { fontFamily: 'Nunito_600SemiBold', fontSize: 14, lineHeight: 20 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 2, marginHorizontal: -6, marginBottom: -6, marginTop: -4 },
  action: { minWidth: minTouchTarget, minHeight: minTouchTarget, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 6 },
  actionText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 14, lineHeight: 20 },
});
