import type { WithSpringConfig } from 'react-native-reanimated';

export type Palette = {
  background: string;
  backgroundElement: string;
  backgroundSelected: string;
  border: string;
  borderStrong: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  brand: string;
  brandDeep: string;
  onBrand: string;
  brandSoft: string;
  brandSoftBorder: string;
  brandSofter: string;
  track: string;
  missedBar: string;
  warm: string;
  warmDeep: string;
  onWarm: string;
  warmSoft: string;
  warmBorder: string;
  danger: string;
  like: string;
  toast: string;
  onToast: string;
  celebrationBackground: string;
  celebrationText: string;
  celebrationTextSecondary: string;
  celebrationKicker: string;
  celebrationHalo: string;
  /** Modal backdrop; not in tokens.json, kept here so no color lives outside the theme. */
  scrim: string;
};

/** Values from the cream and sage handoff `tokens.json` (`color.light` / `color.dark`). */
export const palette: Record<'light' | 'dark', Palette> = {
  light: {
    background: '#F5F0E6',
    backgroundElement: '#FFFDF8',
    backgroundSelected: '#EAE3D3',
    border: '#E3DACA',
    borderStrong: '#8C8577',
    text: '#1C1E1A',
    textSecondary: '#5B5E55',
    textMuted: '#6F6A5E',
    brand: '#3F6B4E',
    brandDeep: '#2C4C37',
    onBrand: '#FFFFFF',
    brandSoft: '#DCE6D8',
    brandSoftBorder: '#C5D4C0',
    brandSofter: '#E4EBDF',
    track: '#CFC6B4',
    missedBar: '#B9C9B4',
    warm: '#D6A243',
    warmDeep: '#A97A25',
    onWarm: '#1C1E1A',
    warmSoft: '#F6E9CC',
    warmBorder: '#E2C27E',
    danger: '#B3412E',
    like: '#B3412E',
    toast: '#1C1E1A',
    onToast: '#F5F0E6',
    celebrationBackground: '#3F6B4E',
    celebrationText: '#F5F0E6',
    celebrationTextSecondary: '#E3ECDF',
    celebrationKicker: '#F5E3B8',
    celebrationHalo: '#4E7D5D',
    scrim: 'rgba(28,30,26,0.55)',
  },
  dark: {
    background: '#151714',
    backgroundElement: '#1E211D',
    backgroundSelected: '#2A2F29',
    border: '#2F342E',
    borderStrong: '#6E7569',
    text: '#F2EDE2',
    textSecondary: '#B5B2A6',
    textMuted: '#8E8B80',
    brand: '#8FB894',
    brandDeep: '#5F8A66',
    onBrand: '#13170F',
    brandSoft: '#26342A',
    brandSoftBorder: '#33463A',
    brandSofter: '#232E25',
    track: '#3A4038',
    missedBar: '#44574A',
    warm: '#E0B25A',
    warmDeep: '#A97A25',
    onWarm: '#1C1E1A',
    warmSoft: '#2E2A1E',
    warmBorder: '#6B5A2E',
    danger: '#F08C76',
    like: '#F08C76',
    toast: '#F2EDE2',
    onToast: '#151714',
    celebrationBackground: '#1F2B22',
    celebrationText: '#F2EDE2',
    celebrationTextSecondary: '#C9D6C6',
    celebrationKicker: '#E0B25A',
    celebrationHalo: '#2B3B2F',
    scrim: 'rgba(0,0,0,0.6)',
  },
};

export const radii = { sm: 12, md: 16, lg: 24, pill: 999 } as const;
/** 3D button ledge height in `brandDeep`. */
export const ledge = 4;
export const borderWidth = 2;
export const minTouchTarget = 44;

export const spacing = { screenPhone: 20, screenDesktop: 44, card: 14 } as const;
export const layout = { tabBarHeight: 76, railWidth: 248, railBreakpoint: 1024, desktopMaxWidth: 1112 } as const;

export const motion = {
  fast: 120,
  base: 220,
  slow: 400,
  spring: {
    press: { damping: 18, stiffness: 400, mass: 0.6 },
    pop: { damping: 12, stiffness: 260, mass: 0.8 },
    celebrate: { damping: 9, stiffness: 180, mass: 1 },
  } satisfies Record<string, WithSpringConfig>,
} as const;

/** Rounded type scale (Nunito). Custom families carry the weight, so never set `fontWeight` next to them. */
export const typography = {
  display: { fontFamily: 'Nunito_900Black', fontSize: 40, lineHeight: 46 },
  title: { fontFamily: 'Nunito_800ExtraBold', fontSize: 28, lineHeight: 34 },
  heading: { fontFamily: 'Nunito_800ExtraBold', fontSize: 20, lineHeight: 26 },
  body: { fontFamily: 'Nunito_600SemiBold', fontSize: 16, lineHeight: 24 },
  bodyStrong: { fontFamily: 'Nunito_700Bold', fontSize: 16, lineHeight: 24 },
  small: { fontFamily: 'Nunito_600SemiBold', fontSize: 14, lineHeight: 20 },
  smallStrong: { fontFamily: 'Nunito_700Bold', fontSize: 14, lineHeight: 20 },
  /** 0.05em tracking at 12 px. */
  caption: { fontFamily: 'Nunito_800ExtraBold', fontSize: 12, lineHeight: 16, letterSpacing: 0.6, textTransform: 'uppercase' as const },
  number: {
    fontFamily: 'Nunito_700Bold',
    fontSize: 16,
    lineHeight: 24,
    fontVariant: ['tabular-nums'] as 'tabular-nums'[],
  },
} as const;
