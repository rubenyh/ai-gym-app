import { Colors } from '@/constants/theme';

import { contrastRatio } from './contrast';
import { palette } from './tokens';

describe('contrastRatio', () => {
  it('matches known WCAG values', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 1);
    expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 1);
  });
});

describe.each(['light', 'dark'] as const)('palette %s', (scheme) => {
  const p = palette[scheme];
  const text: [keyof typeof p, keyof typeof p][] = [
    ['text', 'background'],
    ['text', 'backgroundElement'],
    ['textSecondary', 'background'],
    ['textSecondary', 'backgroundElement'],
    ['onBrand', 'brand'],
    ['onWarm', 'warm'],
    ['textMuted', 'background'],
    ['textMuted', 'backgroundElement'],
    ['text', 'warmSoft'],
    ['onToast', 'toast'],
    ['celebrationText', 'celebrationBackground'],
    ['celebrationTextSecondary', 'celebrationBackground'],
    ['celebrationKicker', 'celebrationBackground'],
    ['text', 'brandSoft'],
    ['text', 'brandSofter'],
    ['danger', 'backgroundElement'],
  ];
  const ui: [keyof typeof p, keyof typeof p][] = [
    ['brand', 'background'],
    ['brand', 'backgroundElement'],
    ['brand', 'track'],
    ['brandDeep', 'background'],
    // Unchecked set circle and logger inputs (input fill = background, inside a backgroundElement card).
    ['borderStrong', 'backgroundElement'],
    ['borderStrong', 'background'],
  ];

  it.each(text)('%s on %s is >= 4.5:1', (fg, bg) => {
    expect(contrastRatio(p[fg], p[bg])).toBeGreaterThanOrEqual(4.5);
  });
  it.each(ui)('%s on %s is >= 3:1', (fg, bg) => {
    expect(contrastRatio(p[fg], p[bg])).toBeGreaterThanOrEqual(3);
  });
});

it('light and dark expose the same keys', () => {
  expect(Object.keys(Colors.light)).toEqual(Object.keys(Colors.dark));
});
