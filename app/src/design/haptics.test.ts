import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

import { haptic } from './haptics';

jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  impactAsync: jest.fn(() => Promise.resolve()),
  NotificationFeedbackType: { Success: 'success' },
  ImpactFeedbackStyle: { Light: 'light' },
}));

const setOS = (os: string) => Object.defineProperty(Platform, 'OS', { get: () => os, configurable: true });

describe('haptic', () => {
  beforeEach(() => jest.clearAllMocks());

  it('is a no-op on web', () => {
    setOS('web');
    haptic('select');
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();
  });

  it('calls selectionAsync once and returns undefined synchronously, swallowing rejections', async () => {
    setOS('ios');
    (Haptics.selectionAsync as jest.Mock).mockReturnValueOnce(Promise.reject(new Error('no engine')));
    const result = haptic('select');
    expect(result).toBeUndefined();
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
    await new Promise((r) => setImmediate(r));
  });

  it('maps success and light kinds', () => {
    setOS('ios');
    haptic('success');
    haptic('light');
    expect(Haptics.notificationAsync).toHaveBeenCalledWith('success');
    expect(Haptics.impactAsync).toHaveBeenCalledWith('light');
  });
});
