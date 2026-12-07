import { Platform, StyleSheet, Text, type TextProps } from 'react-native';

import { Fonts, ThemeColor } from '@/constants/theme';
import { palette, typography } from '@/design/tokens';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';

/** Accent text colors with >= 4.5:1 contrast on background and backgroundElement in each scheme (NFR-06). */
export const AccentColors = {
  light: { link: palette.light.brand, error: palette.light.danger },
  dark: { link: palette.dark.brand, error: palette.dark.danger },
} as const;

export function useAccentColors() {
  return AccentColors[useColorScheme() === 'dark' ? 'dark' : 'light'];
}

export type ThemedTextProps = TextProps & {
  type?: 'default' | 'title' | 'small' | 'smallBold' | 'subtitle' | 'heading' | 'number' | 'caption' | 'link' | 'linkPrimary' | 'code';
  themeColor?: ThemeColor;
};

export function ThemedText({ style, type = 'default', themeColor, ...rest }: ThemedTextProps) {
  const theme = useTheme();
  const accent = useAccentColors();
  const color = type === 'linkPrimary' && !themeColor ? accent.link : theme[themeColor ?? 'text'];

  return <Text style={[{ color }, styles[type], style]} {...rest} />;
}

const styles = StyleSheet.create({
  small: typography.small,
  smallBold: typography.smallStrong,
  default: typography.body,
  title: typography.display,
  subtitle: typography.title,
  heading: typography.heading,
  number: typography.number,
  caption: typography.caption,
  link: { ...typography.smallStrong, lineHeight: 30 },
  linkPrimary: { ...typography.smallStrong, lineHeight: 30 },
  code: {
    fontFamily: Fonts.mono,
    fontWeight: Platform.select({ android: 700 }) ?? 500,
    fontSize: 12,
  },
});
