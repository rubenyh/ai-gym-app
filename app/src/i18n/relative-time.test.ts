import { formatPast, pastFallback } from './relative-time';

// Hermes on Android has no Intl.RelativeTimeFormat: the release APK crashed on History and Train as soon as the
// account had a workout from today or yesterday ("undefined cannot be used as a constructor").
describe('relative time without Intl.RelativeTimeFormat (Hermes)', () => {
  it('spells the same words as Intl for es and en', () => {
    for (const locale of ['es', 'en'] as const) {
      const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
      for (let d = 0; d < 14; d++) expect(pastFallback(d, 'day', locale)).toBe(rtf.format(-d, 'day'));
      for (let w = 1; w < 60; w++) expect(pastFallback(w, 'week', locale)).toBe(rtf.format(-w, 'week'));
    }
  });

  describe('when the engine lacks the constructor', () => {
    const original = Intl.RelativeTimeFormat;
    beforeEach(() => {
      // @ts-expect-error simulate Hermes
      delete Intl.RelativeTimeFormat;
    });
    afterEach(() => {
      Object.defineProperty(Intl, 'RelativeTimeFormat', { value: original, configurable: true, writable: true });
    });

    it('falls back instead of throwing', () => {
      expect(typeof Intl.RelativeTimeFormat).toBe('undefined');
      expect(formatPast(0, 'day', 'es')).toBe('hoy');
      expect(formatPast(1, 'day', 'en')).toBe('yesterday');
      expect(formatPast(3, 'week', 'es')).toBe('hace 3 semanas');
    });
  });
});
