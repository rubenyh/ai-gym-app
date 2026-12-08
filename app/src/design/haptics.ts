import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

export type HapticKind = 'select' | 'success' | 'light';

/** Fire-and-forget haptic feedback. Never await it: saving a set must not wait on a haptic. */
export function haptic(kind: HapticKind): void {
  if (Platform.OS === 'web') return;
  try {
    const pending =
      kind === 'select'
        ? Haptics.selectionAsync()
        : kind === 'success'
          ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
          : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    pending.catch(() => {});
  } catch {
    // Unsupported device or module failure: haptics are best-effort.
  }
}
