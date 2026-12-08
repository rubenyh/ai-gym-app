import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CoachCharacter, PetCharacter, petName, petStageName } from '@/components/characters/characters';
import { useTeam } from '@/features/account/team';
import { LottieMoment } from '@/components/celebration/lottie-moment';
import { ThemedText } from '@/components/themed-text';
import { PressableButton } from '@/components/ui';
import type { SessionDoc } from '@/domain/contracts';
import type { SyncMeta } from '@/domain/repositories';
import { useEntering } from '@/design/motion';
import { motion } from '@/design/tokens';
import { useTheme } from '@/hooks/use-theme';
import { useT, type Translate } from '@/i18n';

import type { Celebration } from './celebrations';
import { badgeLabel, petStageForLevel, rules } from './rules';
import { useCelebrationQueue } from './use-celebrations';

const STAGE_SIZE = 200;

export function celebrationTitle(item: Celebration, t: Translate, pet = 0): string {
  switch (item.kind) {
    case 'level':
      return t('celebrate.level', { level: item.level });
    case 'pet':
      return t('celebrate.pet', { pet: petName(pet), name: petStageName(pet, item.stage, t) });
    case 'badge':
      return t('celebrate.badge', { badge: badgeLabel(item.badgeId, t) });
    case 'week':
      return t('celebrate.week');
  }
}

/** Kicker over the title and the line under it (design "Celebración"). */
export function celebrationCopy(item: Celebration, t: Translate, pet = 0): { kicker: string; body: string } {
  switch (item.kind) {
    case 'level': {
      const stage = petStageForLevel(item.level);
      const at = rules.petStageLevels[stage];
      return {
        kicker: t('celebrate.kicker.level'),
        body: at
          ? t('celebrate.body.levelNext', { pet: petName(pet), name: petStageName(pet, stage + 1, t), level: at })
          : t('celebrate.body.levelTop', { pet: petName(pet) }),
      };
    }
    case 'pet':
      return { kicker: t('celebrate.kicker.pet'), body: t('celebrate.body.pet') };
    case 'badge':
      return { kicker: t('celebrate.kicker.badge'), body: t('celebrate.body.badge') };
    case 'week':
      return { kicker: t('celebrate.kicker.week'), body: t('celebrate.body.week') };
  }
}

/** Decorative confetti from the design: fixed pieces, hidden from assistive tech. */
const CONFETTI = [
  { left: 40, top: 120, width: 10, height: 18, rotate: '24deg', tone: 0 },
  { left: 320, top: 150, width: 12, height: 12, round: true, tone: 1 },
  { left: 82, top: 360, width: 8, height: 16, rotate: '-30deg', tone: 1 },
  { left: 300, top: 330, width: 10, height: 18, rotate: '40deg', tone: 0 },
  { left: 180, top: 96, width: 9, height: 9, round: true, tone: 0 },
  { left: 340, top: 250, width: 8, height: 14, rotate: '-12deg', tone: 1 },
  { left: 28, top: 260, width: 12, height: 8, rotate: '10deg', tone: 0 },
] as const;

/**
 * Full-screen moment for the next server-confirmed celebration (design "Summary + celebration"). One Modal is
 * mounted for the whole queue and stays open from the first item to the last: only its content changes (keyed by
 * item), because unmounting one Modal while mounting the next one is a known iOS failure (the second never
 * presents). It never blocks navigation: Continue, Escape (web) or Android back dismisses, and a tap on the
 * animation skips it.
 */
export function CelebrationOverlay({ sessions }: { sessions?: readonly (SessionDoc & Pick<SyncMeta, 'pendingOps'>)[] } = {}) {
  const { current, dismiss, step, total } = useCelebrationQueue({ sessions });
  const theme = useTheme();
  const reduced = useReducedMotion();
  // Bound to the item on screen: a second press, Escape or back that lands before the next render is ignored.
  // Compared by identity, so a later item with the same key (another account) is not blocked. The hook's
  // `shownRef` guards the same double call on its side (it also claims the next item).
  const dismissedRef = useRef<Celebration | null>(null);
  const [dismissed, setDismissed] = useState<Celebration | null>(null);
  // Each new item ignores Continue, Escape and back for `motion.slow`, so the second tap of a double tap (which
  // lands on the next item's fresh Continue) cannot skip it. Kept under reduced motion: it debounces input.
  const armedRef = useRef<Celebration | null>(null);
  // Mirrors armedRef for rendering: Continue looks disabled until it accepts input.
  const [armed, setArmed] = useState<Celebration | null>(null);
  useEffect(() => {
    if (!current) return;
    const id = setTimeout(() => {
      armedRef.current = current;
      setArmed(current);
    }, motion.slow);
    return () => clearTimeout(id);
  }, [current]);
  const handleDismiss = useCallback(() => {
    if (!current || armedRef.current !== current || dismissedRef.current === current) return;
    dismissedRef.current = current;
    setDismissed(current);
    dismiss();
  }, [current, dismiss]);

  return (
    <Modal
      visible={!!current}
      transparent={false}
      animationType={reduced ? 'none' : 'fade'}
      onRequestClose={handleDismiss}
      testID="celebration-overlay">
      {/* The background stays while iOS fades the Modal out after the last item. */}
      <SafeAreaView style={[styles.flex, { backgroundColor: theme.celebrationBackground }]}>
        {/* The confetti layout is drawn for a 390 pt phone: on wider windows it stays centered around the moment. */}
        <View style={[StyleSheet.absoluteFill, styles.confettiFrame]} aria-hidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
          <View style={styles.confettiBox}>
          {CONFETTI.map((c, i) => (
            <View
              key={i}
              style={[
                styles.confetti,
                { left: c.left, top: c.top, width: c.width, height: c.height, backgroundColor: c.tone ? theme.celebrationTextSecondary : theme.warm },
                'round' in c ? { borderRadius: c.width / 2 } : { transform: [{ rotate: c.rotate }] },
              ]}
            />
          ))}
          </View>
        </View>
        {/* Keyed by item: the next item starts with a fresh Continue and a fresh animation. */}
        {current ? (
          <CelebrationMoment
            key={current.key}
            item={current}
            step={step}
            total={total}
            disabled={dismissed === current || armed !== current}
            onDismiss={handleDismiss}
          />
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}

function CelebrationMoment({ item, step, total, disabled, onDismiss }: { item: Celebration; step: number; total: number; disabled: boolean; onDismiss: () => void }) {
  const t = useT();
  const theme = useTheme();
  const reduced = useReducedMotion();
  const pop = useEntering('pop');
  const team = useTeam();
  const title = celebrationTitle(item, t, team.pet);
  const copy = celebrationCopy(item, t, team.pet);
  const titleRef = useRef<ComponentRef<typeof View>>(null);
  const [animationDone, setAnimationDone] = useState(false);
  const onAnimationDone = useCallback(() => setAnimationDone(true), []);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    // Move keyboard/screen-reader focus to the title once this item's content is in the DOM.
    const id = setTimeout(() => titleRef.current?.focus(), 0);
    return () => clearTimeout(id);
  }, []);

  const character =
    item.kind === 'pet' || item.kind === 'level' ? (
      <PetCharacter who={team.pet} stage={item.kind === 'pet' ? item.stage : petStageForLevel(item.level)} mood="celebrating" size={STAGE_SIZE} />
    ) : (
      <CoachCharacter who={team.coach} mood="celebrating" size={STAGE_SIZE} />
    );

  return (
    <View accessibilityViewIsModal style={styles.content}>
      {total > 1 ? (
        <View accessible accessibilityRole="image" accessibilityLabel={t('celebrate.step', { step, total })} style={styles.dots}>
          {Array.from({ length: total }, (_, i) => (
            <View
              key={i}
              style={[
                styles.dot,
                { width: i + 1 === step ? 28 : 8, backgroundColor: i < step ? theme.celebrationText : theme.celebrationHalo },
              ]}
            />
          ))}
        </View>
      ) : null}
      <ScrollView style={styles.scroll} contentContainerStyle={styles.middle}>
        <View style={[styles.halo, { backgroundColor: theme.celebrationHalo }]}>
          <Animated.View entering={pop}>{character}</Animated.View>
          {/* Under reduced motion the static final frame stays; otherwise the animation leaves once played or skipped. */}
          {reduced || !animationDone ? (
            <View style={StyleSheet.absoluteFill}>
              <LottieMoment kind={item.kind === 'week' ? 'week' : 'burst'} onDone={onAnimationDone} accessibilityLabel={t('celebrate.animation')} />
            </View>
          ) : null}
        </View>
        <ThemedText style={[styles.kicker, { color: theme.celebrationKicker }]}>{copy.kicker}</ThemedText>
        {/* Focus target on web: the wrapper is focusable programmatically only (tabIndex -1). */}
        <View ref={titleRef} tabIndex={Platform.OS === 'web' ? -1 : undefined} style={styles.titleBox}>
          <ThemedText accessibilityRole="header" style={[styles.title, { color: theme.celebrationText }]}>
            {title}
          </ThemedText>
        </View>
        <ThemedText style={[styles.body, { color: theme.celebrationTextSecondary }]}>{copy.body}</ThemedText>
      </ScrollView>
      <View style={styles.actions}>
        <PressableButton size="lg" variant="warm" label={t('celebrate.continue')} onPress={onDismiss} disabled={disabled} testID="celebration-continue" />
      </View>
    </View>
  );
}

const HALO = 250;

const styles = StyleSheet.create({
  confettiFrame: { alignItems: 'center' },
  confettiBox: { width: 390, height: '100%' },
  flex: { flex: 1 },
  content: { flex: 1, alignItems: 'center', paddingTop: 28, paddingHorizontal: 24, paddingBottom: 34 },
  dots: { flexDirection: 'row', gap: 8 },
  dot: { height: 8, borderRadius: 4 },
  // At 200 % text or in a short window the halo, title and body scroll above the button instead of sliding under it.
  scroll: { flex: 1, alignSelf: 'stretch' },
  middle: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 18, paddingVertical: 12 },
  halo: { width: HALO, height: HALO, maxWidth: '100%', borderRadius: HALO / 2, alignItems: 'center', justifyContent: 'center' },
  confetti: { position: 'absolute', borderRadius: 3 },
  kicker: { fontFamily: 'Nunito_800ExtraBold', fontSize: 14, lineHeight: 20, letterSpacing: 1.1, textTransform: 'uppercase', textAlign: 'center' },
  titleBox: { width: '100%', maxWidth: 480 },
  title: { fontFamily: 'Nunito_900Black', fontSize: 40, lineHeight: 46, textAlign: 'center' },
  body: { fontFamily: 'Nunito_600SemiBold', fontSize: 17, lineHeight: 25, textAlign: 'center', maxWidth: 300 },
  actions: { width: '100%', maxWidth: 480, paddingTop: 12 },
});
