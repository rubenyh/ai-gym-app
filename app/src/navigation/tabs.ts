import type { AndroidSymbol } from 'expo-symbols';
import type { SFSymbol } from 'sf-symbols-typescript';

import type { IconName } from '@/components/ui/icon';
import type { MessageKey } from '@/i18n';

/**
 * Single source of truth for the main tab shell (docs/product/SCREENS_AND_FLOWS.md#navigation).
 * Reorder, rename, or replace tabs here only; feature modules must not depend on tab order.
 * `name` must match a route file in src/app/(tabs)/ (`index` is the Home route).
 */
export type TabDefinition = {
  name: string;
  /** English text; the UI renders `labelKey` through useT(). */
  label: string;
  labelKey: MessageKey;
  /** Native tabs use platform symbols; the web bar and rail draw the design's stroke icon. */
  icon: { ios: SFSymbol; android: AndroidSymbol; web: IconName };
};

export const TABS: readonly TabDefinition[] = [
  { name: 'index', label: 'Home', labelKey: 'tabs.home', icon: { ios: 'house', android: 'home', web: 'home' } },
  { name: 'workouts', label: 'Workouts', labelKey: 'tabs.workouts', icon: { ios: 'dumbbell', android: 'fitness_center', web: 'train' } },
  { name: 'coach', label: 'Coach', labelKey: 'tabs.coach', icon: { ios: 'sparkles', android: 'psychology', web: 'coach' } },
  { name: 'community', label: 'Community', labelKey: 'tabs.community', icon: { ios: 'person.2', android: 'groups', web: 'community' } },
  { name: 'progress', label: 'Progress', labelKey: 'tabs.progress', icon: { ios: 'chart.bar', android: 'bar_chart', web: 'progress' } },
];
