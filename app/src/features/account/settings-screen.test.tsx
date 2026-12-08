import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react-native';

import { SettingsScreen } from './settings-screen';

jest.mock('expo-router', () => ({ Link: ({ children }: { children: ReactNode }) => children }));
jest.mock('@/services/supabase/client', () => ({ supabase: {} }));
jest.mock('./avatar-picker', () => ({ AvatarPicker: () => null }));
jest.mock('./account-provider', () => ({
  useAccount: () => ({
    state: {
      kind: 'ready',
      account: {
        profile: { id: 'u1', handle: 'ana', displayName: 'Ana', visibility: 'private', avatarPath: null },
        settings: { weightUnit: 'kg', lengthUnit: 'cm', timezone: 'America/Tijuana' },
      },
    },
    refresh: jest.fn(),
    signOut: jest.fn(),
  }),
}));
jest.mock('@/db/repositories-context', () => ({
  useLocalQuery: () => null,
  useRepositories: () => ({}),
  useSyncEngine: () => ({}),
}));

const saved = process.env.EXPO_PUBLIC_COACH_API_URL;
afterEach(() => {
  if (saved === undefined) delete process.env.EXPO_PUBLIC_COACH_API_URL;
  else process.env.EXPO_PUBLIC_COACH_API_URL = saved;
});

describe('SettingsScreen training profile link (D-39)', () => {
  it('is hidden when the build has no coach service', async () => {
    delete process.env.EXPO_PUBLIC_COACH_API_URL;
    await render(<SettingsScreen />);
    expect(screen.getByText('Sync status')).toBeTruthy();
    expect(screen.queryByText('Training profile (private)')).toBeNull();
  });

  it('is shown when the coach service is configured', async () => {
    process.env.EXPO_PUBLIC_COACH_API_URL = 'https://coach.example';
    await render(<SettingsScreen />);
    expect(screen.getByText('Training profile (private)')).toBeTruthy();
  });
});
