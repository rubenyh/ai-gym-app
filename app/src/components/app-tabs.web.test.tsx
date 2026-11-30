import type { ReactElement, ReactNode } from 'react';
import { useWindowDimensions } from 'react-native';
import { render, screen } from '@testing-library/react-native';

import { TABS } from '@/navigation/tabs';

import AppTabs from './app-tabs.web';

jest.mock('expo-router/ui', () => ({
  Tabs: ({ children }: { children: ReactNode }) => <>{children}</>,
  TabSlot: () => null,
  TabList: ({ children }: { children: ReactNode }) => <>{children}</>,
  TabTrigger: ({ name, children }: { name: string; children: ReactElement<{ isFocused: boolean }> }) =>
    jest.requireActual<typeof import('react')>('react').cloneElement(children, { isFocused: name === 'index' }),
}));
jest.mock('@/features/workouts/active-session-bar', () => ({ ActiveSessionBar: () => null }));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: jest.fn() }));

function setWidth(width: number) {
  jest.mocked(useWindowDimensions).mockReturnValue({ width, height: 800, scale: 1, fontScale: 1 });
}

describe('AppTabs (web)', () => {
  it('renders a vertical side rail with the wordmark at desktop width', async () => {
    setWidth(1280);
    await render(<AppTabs />);
    expect(screen.getByRole('tablist').props['aria-orientation']).toBe('vertical');
    expect(screen.getByText('AI Gym')).toBeTruthy();
    for (const tab of TABS) expect(screen.getByText(tab.label)).toBeTruthy();
    expect(screen.getByText('Home')).toBeTruthy();
  });

  it('renders a horizontal bottom bar without wordmark at phone width', async () => {
    setWidth(390);
    await render(<AppTabs />);
    expect(screen.getByRole('tablist').props['aria-orientation']).toBe('horizontal');
    expect(screen.queryByText('AI Gym')).toBeNull();
    for (const tab of TABS) expect(screen.getByText(tab.label)).toBeTruthy();
  });

  it('marks only the focused tab as the current page', async () => {
    setWidth(390);
    await render(<AppTabs />);
    const tabs = screen.getAllByRole('tab');
    expect(tabs.filter((t) => t.props['aria-current'] === 'page')).toHaveLength(1);
    expect(tabs[0].props['aria-current']).toBe('page');
  });
});
