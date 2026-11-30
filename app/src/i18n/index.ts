import { useLocales } from 'expo-localization';

import { en, type Message, type MessageKey } from './en';
import { es } from './es';

export type { Message, MessageKey };
export type Locale = 'en' | 'es';
export type Translate = (key: MessageKey, params?: Record<string, string | number>) => string;

const dictionaries: Record<Locale, Record<MessageKey, Message>> = { en, es };

/** Any `es-*` tag gives Spanish; the first supported tag wins; everything else is English. */
export function resolveLocale(tags: readonly string[]): Locale {
  for (const tag of tags) {
    const language = tag.toLowerCase().split(/[-_]/)[0];
    if (language === 'es') return 'es';
    if (language === 'en') return 'en';
  }
  return 'en';
}

/** True when `key` is a known message key (for ids that come from data, such as badge ids). */
export function isMessageKey(key: string): key is MessageKey {
  return Object.prototype.hasOwnProperty.call(en, key);
}

export function createTranslator(locale: Locale): Translate {
  const rules = new Intl.PluralRules(locale);
  return (key, params) => {
    const entry = dictionaries[locale][key];
    let text: string;
    if (typeof entry === 'string') {
      text = entry;
    } else {
      const form = typeof params?.count === 'number' ? rules.select(params.count) : 'other';
      text = form === 'one' ? entry.one : entry.other;
    }
    return text.replace(/\{(\w+)\}/g, (match, name: string) =>
      params && name in params ? String(params[name]) : match,
    );
  };
}

export function useLocale(): Locale {
  const locales = useLocales();
  return resolveLocale(locales.map((l) => l.languageTag));
}

export function useT(): Translate {
  const locale = useLocale();
  return createTranslator(locale);
}
