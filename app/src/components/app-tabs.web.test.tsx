import type { ReactElement, ReactNode } from 'react';
import { useWindowDimensions } from 'react-native';
import { render, screen } from '@testing-library/react-native';

import { TABS } from '@/navigation/tabs';

import AppTabs from './app-tabs.web';

jest.mock('expo-router/ui', () => ({
  Tabs: ({ children }: { children: ReactNode }) => <>{children}</>,
  TabSlot: () => null,
  TabList: ({ children }: { children: ReactElement<{ style?: object }> }) => {
    // Mirror expo-router's Slot: an array style on an asChild child throws there.
    if (Array.isArray(children.props.style)) throw new Error('You are passing an array of styles to a child of <Slot>');
    // Mirror TabList's default style, which the Slot merges under the child's own style.
    return jest.requireActual<typeof import('react')>('react').cloneElement(children, {
      style: { flexDirection: 'row', justifyContent: 'space-between', ...children.props.style },
    });
  },
  TabTrigger: ({ name, children }: { name: string; children: ReactElement<{ isFocused: boolean }> }) =>
    jest.requireActual<typeof import('react')>('react').cloneElement(children, { isFocused: name === 'index' }),
}));
jest.mock('@/features/workouts/active-session-bar', () => ({ ActiveSessionBar: () => null }));
jest.mock('expo-router', () => ({ Link: ({ children }: { children: ReactNode }) => children }));
jest.mock('@/components/characters/rive-character', () => ({ RiveCharacter: () => null }));
jest.mock('@/features/account/account-provider', () => ({
  useAccount: () => ({ state: { kind: 'ready', account: { profile: { displayName: 'Ana' } } } }),
}));
jest.mock('@/features/account/team', () => ({ useTeam: () => ({ coach: 1, pet: 2 }) }));
jest.mock('@/db/repositories-context', () => ({ useLocalQuery: () => ({ level: 6 }) }));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: jest.fn() }));

function setWidth(width: number) {
  jest.mocked(useWindowDimensions).mockReturnValue({ width, height: 800, scale: 1, fontScale: 1 });
}

const savedCoachUrl = process.env.EXPO_PUBLIC_COACH_API_URL;
// The layout tests below cover the full five-tab shell, i.e. a build with the coach service configured.
beforeEach(() => {
  process.env.EXPO_PUBLIC_COACH_API_URL = 'https://coach.example';
});
afterAll(() => {
  if (savedCoachUrl === undefined) delete process.env.EXPO_PUBLIC_COACH_API_URL;
  else process.env.EXPO_PUBLIC_COACH_API_URL = savedCoachUrl;
});

describe('AppTabs (web)', () => {
  it('renders a vertical side rail with the wordmark at desktop width', async () => {
    setWidth(1280);
    await render(<AppTabs />);
    expect(screen.getByRole('tablist').props['aria-orientation']).toBe('vertical');
    expect(screen.getByText('AI Gym')).toBeTruthy();
    for (const tab of TABS) expect(screen.getByText(tab.label)).toBeTruthy();
    expect(screen.getByText('Home')).toBeTruthy();
    expect(screen.getByText('Brote · Level 6')).toBeTruthy();
    expect(screen.getByText('Coach: Vale · Change')).toBeTruthy();
    expect(screen.getByText('Ana · Settings')).toBeTruthy();
  });

  it('renders a horizontal bottom bar without wordmark at phone width', async () => {
    setWidth(390);
    await render(<AppTabs />);
    expect(screen.getByRole('tablist').props['aria-orientation']).toBe('horizontal');
    expect(screen.queryByText('AI Gym')).toBeNull();
    for (const tab of TABS) expect(screen.getByText(tab.label)).toBeTruthy();
  });

  it.each([390, 1280])('passes a flat style object to the TabList child at %i px', async (width) => {
    setWidth(width);
    await render(<AppTabs />);
    expect(Array.isArray(screen.getByRole('tablist').props.style)).toBe(false);
  });

  it('stacks the rail tabs in a column at desktop width (TabList defaults to a row)', async () => {
    setWidth(1280);
    await render(<AppTabs />);
    const style = screen.getByRole('tablist').props.style;
    expect(style.flexDirection).toBe('column');
    expect(style.justifyContent).toBe('flex-start');
  });

  it('keeps the bottom bar a row at phone width', async () => {
    setWidth(390);
    await render(<AppTabs />);
    expect(screen.getByRole('tablist').props.style.flexDirection).toBe('row');
  });

  it('wraps the bottom bar instead of truncating labels at 200 % zoom (195 px)', async () => {
    setWidth(195);
    await render(<AppTabs />);
    expect(screen.getByRole('tablist').props.style.flexWrap).toBe('wrap');
    for (const tab of TABS) expect(screen.getByText(tab.label).props.numberOfLines).toBeUndefined();
  });

  it('marks only the focused tab as the current page', async () => {
    setWidth(390);
    await render(<AppTabs />);
    const tabs = screen.getAllByRole('tab');
    expect(tabs.filter((t) => t.props['aria-current'] === 'page')).toHaveLength(1);
    expect(tabs[0].props['aria-current']).toBe('page');
  });
});

describe('AppTabs (web) without a coach service (D-39)', () => {
  beforeEach(() => {
    delete process.env.EXPO_PUBLIC_COACH_API_URL;
  });

  it.each([390, 1440])('shows four tabs and no Coach at %i px', async (width) => {
    setWidth(width);
    await render(<AppTabs />);
    expect(screen.getAllByRole('tab')).toHaveLength(4);
    for (const label of ['Home', 'Workouts', 'Community', 'Progress']) expect(screen.getByText(label)).toBeTruthy();
    expect(screen.queryByText('Coach')).toBeNull();
  });

  it('still shows the chosen coach on the rail team card', async () => {
    setWidth(1440);
    await render(<AppTabs />);
    expect(screen.getByText('Coach: Vale · Change')).toBeTruthy();
  });
});
