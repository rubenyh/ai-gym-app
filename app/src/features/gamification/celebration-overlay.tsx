import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Modal, Platform, StyleSheet, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CoachCharacter, PetCharacter, petName, petStageName } from '@/components/characters/characters';
import { useTeam } from '@/features/account/team';
import { LottieMoment } from '@/components/celebration/lottie-moment';
import { ThemedText } from '@/components/themed-text';
import { PressableButton } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { SessionDoc } from '@/domain/contracts';
import type { SyncMeta } from '@/domain/repositories';
import { useEntering } from '@/design/motion';
import { motion } from '@/design/tokens';
import { useTheme } from '@/hooks/use-theme';
import { useT, type Translate } from '@/i18n';

import type { Celebration } from './celebrations';
import { badgeLabel, petStageForLevel } from './rules';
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

/**
 * Full-screen moment for the next server-confirmed celebration (design "Summary + celebration"). One Modal is
 * mounted for the whole queue and stays open from the first item to the last: only its content changes (keyed by
 * item), because unmounting one Modal while mounting the next one is a known iOS failure (the second never
 * presents). It never blocks navigation: Continue, Escape (web) or Android back dismisses, and a tap on the
 * animation skips it.
 */
export function CelebrationOverlay({ sessions }: { sessions?: readonly (SessionDoc & Pick<SyncMeta, 'pendingOps'>)[] } = {}) {
  const { current, dismiss } = useCelebrationQueue({ sessions });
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
  useEffect(() => {
    if (!current) return;
    const id = setTimeout(() => {
      armedRef.current = current;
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
      <SafeAreaView style={[styles.flex, { backgroundColor: theme.background }]}>
        {/* Keyed by item: the next item starts with a fresh (enabled) Continue and a fresh animation. */}
        {current ? <CelebrationMoment key={current.key} item={current} dismissed={dismissed === current} onDismiss={handleDismiss} /> : null}
      </SafeAreaView>
    </Modal>
  );
}

function CelebrationMoment({ item, dismissed, onDismiss }: { item: Celebration; dismissed: boolean; onDismiss: () => void }) {
  const t = useT();
  const reduced = useReducedMotion();
  const pop = useEntering('pop');
  const team = useTeam();
  const title = celebrationTitle(item, t, team.pet);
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
      <View style={styles.stage}>
        <Animated.View entering={pop}>{character}</Animated.View>
        {/* Under reduced motion the static final frame stays; otherwise the animation leaves once played or skipped. */}
        {reduced || !animationDone ? (
          <View style={StyleSheet.absoluteFill}>
            <LottieMoment kind={item.kind === 'week' ? 'week' : 'burst'} onDone={onAnimationDone} accessibilityLabel={t('celebrate.animation')} />
          </View>
        ) : null}
      </View>
      {/* Focus target on web: the wrapper is focusable programmatically only (tabIndex -1). */}
      <View ref={titleRef} tabIndex={Platform.OS === 'web' ? -1 : undefined} style={styles.titleBox}>
        <ThemedText type="subtitle" accessibilityRole="header" style={styles.title}>
          {title}
        </ThemedText>
      </View>
      <View style={styles.actions}>
        <PressableButton size="lg" label={t('celebrate.continue')} onPress={onDismiss} disabled={dismissed} testID="celebration-continue" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.four, padding: Spacing.four },
  stage: { width: STAGE_SIZE, height: STAGE_SIZE, alignItems: 'center', justifyContent: 'center' },
  titleBox: { width: '100%', maxWidth: 480 },
  title: { textAlign: 'center' },
  actions: { width: '100%', maxWidth: 480 },
});
