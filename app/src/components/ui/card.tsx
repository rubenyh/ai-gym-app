import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { borderWidth } from '@/design/tokens';
import { useTheme } from '@/hooks/use-theme';

/** `soft` = brandSoft panel (pet hero); `reward` = warmSoft (records, XP). */
export type CardTone = 'default' | 'soft' | 'reward' | 'brand' | 'warm';

export function Card({ children, style, tone = 'default' }: { children: ReactNode; style?: StyleProp<ViewStyle>; tone?: CardTone }) {
  const theme = useTheme();
  const colors =
    tone === 'brand'
      ? { backgroundColor: theme.brand, borderColor: theme.brandDeep }
      : tone === 'warm'
        ? { backgroundColor: theme.warm, borderColor: theme.warmDeep }
        : tone === 'soft'
          ? { backgroundColor: theme.brandSoft, borderColor: theme.brandSoftBorder }
          : tone === 'reward'
            ? { backgroundColor: theme.warmSoft, borderColor: theme.warmBorder }
            : { backgroundColor: theme.backgroundElement, borderColor: theme.border };
  return <View style={[styles.card, colors, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  card: { borderRadius: 22, borderWidth, padding: 16, gap: 10 },
});
