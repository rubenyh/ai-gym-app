import type { WithSpringConfig } from 'react-native-reanimated';

export type Palette = {
  text: string;
  textSecondary: string;
  background: string;
  backgroundElement: string;
  backgroundSelected: string;
  border: string;
  /** Interactive control outlines (inputs, unchecked toggles): >= 3:1 on background and backgroundElement. */
  borderStrong: string;
  brand: string;
  brandDeep: string;
  onBrand: string;
  warm: string;
  warmDeep: string;
  onWarm: string;
  success: string;
  successDeep: string;
  danger: string;
  link: string;
};

export const palette: Record<'light' | 'dark', Palette> = {
  light: {
    text: '#23264F',
    textSecondary: '#555985',
    background: '#EEE9FB',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#DDD6F5',
    border: '#CFC7EE',
    borderStrong: '#767BAA',
    brand: '#2447D6',
    brandDeep: '#17309A',
    onBrand: '#FFFFFF',
    warm: '#F2A65E',
    warmDeep: '#C77A2E',
    onWarm: '#23264F',
    success: '#1E8A4C',
    successDeep: '#146636',
    danger: '#C62828',
    link: '#1F3FBF',
  },
  dark: {
    text: '#F3F3FF',
    textSecondary: '#B4B8E0',
    background: '#12142E',
    backgroundElement: '#1C1F42',
    backgroundSelected: '#2A2E5E',
    border: '#343972',
    borderStrong: '#6F75B8',
    brand: '#6F8CFF',
    brandDeep: '#3F5BD0',
    onBrand: '#0B0D26',
    warm: '#F2A65E',
    warmDeep: '#B8742F',
    onWarm: '#23264F',
    success: '#4CD08A',
    successDeep: '#2E9E63',
    danger: '#FF8A80',
    link: '#8FA8FF',
  },
};

export const radii = { sm: 12, md: 16, lg: 24 } as const;
/** 3D button ledge height in `brandDeep`. */
export const ledge = 4;
export const borderWidth = 2;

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
  number: {
    fontFamily: 'Nunito_700Bold',
    fontSize: 16,
    lineHeight: 24,
    fontVariant: ['tabular-nums'] as 'tabular-nums'[],
  },
} as const;
