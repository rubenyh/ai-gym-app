import type { ReactNode } from 'react';
import { render } from '@testing-library/react-native';

import AppTabs from './app-tabs';

const mockTriggers: { name: string; hidden?: boolean }[] = [];

jest.mock('expo-router/native-tabs', () => {
  const NativeTabs = ({ children }: { children: ReactNode }) => <>{children}</>;
  const Trigger = (props: { name: string; hidden?: boolean }) => {
    mockTriggers.push({ name: props.name, hidden: props.hidden });
    return null;
  };
  Trigger.Label = function Label() {
    return null;
  };
  Trigger.Icon = function Icon() {
    return null;
  };
  NativeTabs.Trigger = Trigger;
  return { NativeTabs };
});
jest.mock('@/features/workouts/active-session-bar', () => ({ ActiveSessionBar: () => null }));

const saved = process.env.EXPO_PUBLIC_COACH_API_URL;

beforeEach(() => {
  mockTriggers.length = 0;
});
afterAll(() => {
  if (saved === undefined) delete process.env.EXPO_PUBLIC_COACH_API_URL;
  else process.env.EXPO_PUBLIC_COACH_API_URL = saved;
});

const shown = () => mockTriggers.filter((t) => !t.hidden).map((t) => t.name);

describe('AppTabs (native)', () => {
  it('hides the coach route from the tab bar when the build has no coach service (D-39)', async () => {
    delete process.env.EXPO_PUBLIC_COACH_API_URL;
    await render(<AppTabs />);
    expect(shown()).toEqual(['index', 'workouts', 'community', 'progress']);
    // coach.tsx still exists, so it keeps a trigger, marked hidden, instead of appearing as an untriggered route.
    expect(mockTriggers.find((t) => t.name === 'coach')?.hidden).toBe(true);
  });

  it('shows all five tabs when the coach service is configured', async () => {
    process.env.EXPO_PUBLIC_COACH_API_URL = 'https://coach.example';
    await render(<AppTabs />);
    expect(shown()).toEqual(['index', 'workouts', 'coach', 'community', 'progress']);
  });
});
