import { StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';

import { PetCharacter } from '@/components/characters/characters';
import { ThemedText } from '@/components/themed-text';
import { useLocalQuery } from '@/db/repositories-context';
import { useEntering } from '@/design/motion';
import { useTeam } from '@/features/account/team';
import { petStageForLevel } from '@/features/gamification/rules';
import { useTheme } from '@/hooks/use-theme';

/** HANDOFF §3 Toast: `toast` surface with the celebrating pet at 52 px, announced politely. Place it inside a positioned parent. */
export function Toast({ text, bottom = 100 }: { text: string; bottom?: number }) {
  const theme = useTheme();
  const team = useTeam();
  const level = useLocalQuery((r) => r.rewardCache.get(), [])?.level ?? 1;
  const entering = useEntering('rise', 0);
  return (
    <Animated.View entering={entering} accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.toast, { bottom, backgroundColor: theme.toast }]}>
      <PetCharacter who={team.pet} stage={petStageForLevel(level)} mood="celebrating" size={52} />
      <ThemedText style={[styles.text, { color: theme.onToast }]}>{text}</ThemedText>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    left: 16,
    right: 16,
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
  text: { flex: 1, fontFamily: 'Nunito_800ExtraBold', fontSize: 15, lineHeight: 20 },
});
