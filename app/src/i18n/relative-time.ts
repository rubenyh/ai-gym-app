import type { Locale } from './index';

/**
 * "hoy", "ayer", "hace 3 días", "hace 2 semanas" for a past offset. Uses `Intl.RelativeTimeFormat` when the engine has
 * it; Hermes on Android does not (calling it crashed the release APK), so the fallback spells the same words for es/en.
 */
export function formatPast(amount: number, unit: 'day' | 'week', locale: Locale): string {
  if (typeof Intl !== 'undefined' && typeof Intl.RelativeTimeFormat === 'function') {
    return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(-amount, unit);
  }
  return pastFallback(amount, unit, locale);
}

export function pastFallback(amount: number, unit: 'day' | 'week', locale: Locale): string {
  const es = locale === 'es';
  if (unit === 'day') {
    if (amount === 0) return es ? 'hoy' : 'today';
    if (amount === 1) return es ? 'ayer' : 'yesterday';
    if (amount === 2 && es) return 'anteayer';
    return es ? `hace ${amount} días` : `${amount} days ago`;
  }
  if (amount === 1) return es ? 'la semana pasada' : 'last week';
  return es ? `hace ${amount} semanas` : `${amount} weeks ago`;
}
