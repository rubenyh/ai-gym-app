export type Message = string | { one: string; other: string };

/** Source of truth for message keys. Later tasks add their keys here and in `es.ts`. */
export const en = {
  'tabs.home': 'Home',
  'tabs.workouts': 'Workouts',
  'tabs.coach': 'Coach',
  'tabs.community': 'Community',
  'tabs.progress': 'Progress',
  'home.greeting': 'Hi, {name}',
  'common.sets': { one: '{count} set', other: '{count} sets' },
} as const satisfies Record<string, Message>;

export type MessageKey = keyof typeof en;
