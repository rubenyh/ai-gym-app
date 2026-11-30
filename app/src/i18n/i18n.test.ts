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
