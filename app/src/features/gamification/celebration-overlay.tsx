import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Modal, Platform, StyleSheet, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CoachCharacter, PetCharacter, petStageName } from '@/components/characters/characters';
import { LottieMoment } from '@/components/celebration/lottie-moment';
import { ThemedText } from '@/components/themed-text';
import { PressableButton } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { SessionDoc } from '@/domain/contracts';
import type { SyncMeta } from '@/domain/repositories';
import { useEntering } from '@/design/motion';
import { useTheme } from '@/hooks/use-theme';
import { useT, type Translate } from '@/i18n';

import type { Celebration } from './celebrations';
import { badgeLabel, petStageForLevel } from './rules';
import { useCelebrationQueue } from './use-celebrations';

const STAGE_SIZE = 200;

export function celebrationTitle(item: Celebration, t: Translate): string {
  switch (item.kind) {
    case 'level':
      return t('celebrate.level', { level: item.level });
    case 'pet':
      return t('celebrate.pet', { name: petStageName(item.stage, t) });
    case 'badge':
      return t('celebrate.badge', { badge: badgeLabel(item.badgeId, t) });
    case 'week':
      return t('celebrate.week');
  }
}

/**
 * Full-screen moment for the next server-confirmed celebration (design "Summary + celebration"). Renders
 * nothing while the queue is empty. It never blocks navigation: Continue, Escape (web) or Android back
 * dismisses, and a tap on the animation skips it.
 */
export function CelebrationOverlay({ sessions }: { sessions?: readonly (SessionDoc & Pick<SyncMeta, 'pendingOps'>)[] } = {}) {
  const { current, dismiss } = useCelebrationQueue({ sessions });
  if (!current) return null;
  // Keyed by item: the next item starts with a fresh (enabled) Continue and a fresh animation.
  return <CelebrationMoment key={current.key} item={current} onDismiss={dismiss} />;
}

function CelebrationMoment({ item, onDismiss }: { item: Celebration; onDismiss: () => void }) {
  const t = useT();
  const theme = useTheme();
  const reduced = useReducedMotion();
  const pop = useEntering('pop');
  const title = celebrationTitle(item, t);
  const titleRef = useRef<ComponentRef<typeof View>>(null);
  const [animationDone, setAnimationDone] = useState(false);
  // The ref stops a second press that lands before the disabled state renders (double tap).
  const dismissedRef = useRef(false);
  const [dismissed, setDismissed] = useState(false);

  const handleDismiss = useCallback(() => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    setDismissed(true);
    onDismiss();
  }, [onDismiss]);
  const onAnimationDone = useCallback(() => setAnimationDone(true), []);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    // Move keyboard/screen-reader focus to the title once the modal content is in the DOM.
    const id = setTimeout(() => titleRef.current?.focus(), 0);
    return () => clearTimeout(id);
  }, []);

  const character =
    item.kind === 'pet' || item.kind === 'level' ? (
      <PetCharacter stage={item.kind === 'pet' ? item.stage : petStageForLevel(item.level)} mood="celebrating" size={STAGE_SIZE} />
    ) : (
      <CoachCharacter mood="celebrating" size={STAGE_SIZE} />
    );

  return (
    <Modal
      visible
      transparent={false}
      animationType={reduced ? 'none' : 'fade'}
      onRequestClose={handleDismiss}
      testID="celebration-overlay">
      <SafeAreaView style={[styles.flex, { backgroundColor: theme.background }]}>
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
            <PressableButton size="lg" label={t('celebrate.continue')} onPress={handleDismiss} disabled={dismissed} testID="celebration-continue" />
          </View>
        </View>
      </SafeAreaView>
    </Modal>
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
