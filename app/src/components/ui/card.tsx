import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { borderWidth, radii } from '@/design/tokens';
import { useTheme } from '@/hooks/use-theme';

export type CardTone = 'default' | 'brand' | 'warm';

export function Card({ children, style, tone = 'default' }: { children: ReactNode; style?: StyleProp<ViewStyle>; tone?: CardTone }) {
  const theme = useTheme();
  const colors =
    tone === 'brand'
      ? { backgroundColor: theme.brand, borderColor: theme.brandDeep }
      : tone === 'warm'
        ? { backgroundColor: theme.warm, borderColor: theme.warmDeep }
        : { backgroundColor: theme.backgroundElement, borderColor: theme.border };
  return <View style={[styles.card, colors, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  card: { borderRadius: radii.lg, borderWidth, padding: 16, gap: 8 },
});
