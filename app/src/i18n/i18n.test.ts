import { createTranslator, resolveLocale } from './index';

describe('resolveLocale', () => {
  it.each([
    [['es-MX'], 'es'],
    [['es-419'], 'es'],
    [['pt-BR', 'es-ES'], 'es'],
    [['pt-BR'], 'en'],
    [['en-GB'], 'en'],
    [[], 'en'],
  ] as const)('%j -> %s', (tags, expected) => {
    expect(resolveLocale(tags)).toBe(expected);
  });

  it('first supported tag wins', () => {
    expect(resolveLocale(['en-US', 'es-MX'])).toBe('en');
  });
});

describe('createTranslator', () => {
  it('translates tab labels', () => {
    expect(createTranslator('es')('tabs.home')).toBe('Inicio');
    expect(createTranslator('en')('tabs.home')).toBe('Home');
  });

  it('interpolates params', () => {
    expect(createTranslator('en')('home.greeting', { name: 'Ana' })).toBe('Hi, Ana');
  });

  it('picks plural forms', () => {
    const en = createTranslator('en');
    expect(en('common.sets', { count: 1 })).toBe('1 set');
    expect(en('common.sets', { count: 3 })).toBe('3 sets');
    const es = createTranslator('es');
    expect(es('common.sets', { count: 1 })).toBe('1 serie');
    expect(es('common.sets', { count: 3 })).toBe('3 series');
  });
});

describe('translator cache and plural fallback', () => {
  it('returns the same translator function for a locale', () => {
    expect(createTranslator('en')).toBe(createTranslator('en'));
    expect(createTranslator('es')).toBe(createTranslator('es'));
    expect(createTranslator('en')).not.toBe(createTranslator('es'));
  });

  it('builds Intl.PluralRules lazily, once per locale', () => {
    const Original = Intl.PluralRules;
    let constructed = 0;
    class CountingPluralRules extends Original {
      constructor(...args: ConstructorParameters<typeof Original>) {
        super(...args);
        constructed += 1;
      }
    }
    (Intl as { PluralRules: unknown }).PluralRules = CountingPluralRules;
    try {
      jest.isolateModules(() => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { createTranslator: fresh } = require('./index') as typeof import('./index');
        fresh('en')('tabs.home');
        expect(constructed).toBe(0);
        expect(fresh('en')('common.sets', { count: 2 })).toBe('2 sets');
        expect(fresh('en')('common.sets', { count: 1 })).toBe('1 set');
        expect(constructed).toBe(1);
      });
    } finally {
      (Intl as { PluralRules: unknown }).PluralRules = Original;
    }
  });

  it('falls back to one/other when Intl.PluralRules is missing', () => {
    const original = Intl.PluralRules;
    // Simulate a JS engine without Intl.PluralRules.
    (Intl as { PluralRules?: unknown }).PluralRules = undefined;
    try {
      jest.isolateModules(() => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { createTranslator: fresh } = require('./index') as typeof import('./index');
        expect(fresh('en')('common.sets', { count: 1 })).toBe('1 set');
        expect(fresh('en')('common.sets', { count: 0 })).toBe('0 sets');
        expect(fresh('es')('common.sets', { count: 1 })).toBe('1 serie');
        expect(fresh('es')('common.sets', { count: 4 })).toBe('4 series');
      });
    } finally {
      (Intl as { PluralRules?: unknown }).PluralRules = original;
    }
  });
});
