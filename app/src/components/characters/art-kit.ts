import { palette } from '@/design/tokens';

/** Fixed character colors (same in light and dark: a character keeps its look). */
export const ART = {
  blue: palette.light.brand,
  blueDeep: palette.light.brandDeep,
  ink: palette.light.text,
  warm: palette.light.warm,
  warmDeep: palette.light.warmDeep,
  white: '#FFFFFF',
} as const;

/** Four-point sparkle centred on (x, y) with radius r. */
export function sparklePath(x: number, y: number, r: number): string {
  const k = r * 0.3;
  return `M${x} ${y - r}L${x + k} ${y - k}L${x + r} ${y}L${x + k} ${y + k}L${x} ${y + r}L${x - k} ${y + k}L${x - r} ${y}L${x - k} ${y - k}Z`;
}
