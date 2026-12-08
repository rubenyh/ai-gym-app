import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { TABS, visibleTabs } from './tabs';

describe('tab shell config', () => {
  it('matches the tab order in docs/product/SCREENS_AND_FLOWS.md', () => {
    expect(TABS.map((t) => t.label)).toEqual(['Home', 'Workouts', 'Coach', 'Community', 'Progress']);
  });

  it('has a label key per tab in the same order', () => {
    expect(TABS.map((t) => t.labelKey)).toEqual([
      'tabs.home',
      'tabs.workouts',
      'tabs.coach',
      'tabs.community',
      'tabs.progress',
    ]);
  });

  it('has unique route names', () => {
    const names = TABS.map((t) => t.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it.each(TABS.map((t) => t.name))('has a route file for "%s"', (name) => {
    expect(existsSync(join(__dirname, '..', 'app', '(tabs)', `${name}.tsx`))).toBe(true);
  });

  describe('coach availability (D-39)', () => {
    const saved = process.env.EXPO_PUBLIC_COACH_API_URL;
    afterEach(() => {
      if (saved === undefined) delete process.env.EXPO_PUBLIC_COACH_API_URL;
      else process.env.EXPO_PUBLIC_COACH_API_URL = saved;
    });

    it('hides the Coach tab when the build has no coach service', () => {
      delete process.env.EXPO_PUBLIC_COACH_API_URL;
      expect(visibleTabs().map((t) => t.label)).toEqual(['Home', 'Workouts', 'Community', 'Progress']);
      process.env.EXPO_PUBLIC_COACH_API_URL = '  ';
      expect(visibleTabs()).toHaveLength(4);
    });

    it('keeps all five tabs when the coach service is configured', () => {
      process.env.EXPO_PUBLIC_COACH_API_URL = 'https://coach.example';
      expect(visibleTabs().map((t) => t.label)).toEqual(['Home', 'Workouts', 'Coach', 'Community', 'Progress']);
    });
  });
});
