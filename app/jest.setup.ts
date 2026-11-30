// Reanimated provides its own Jest setup (mocks worklets/native animation driver).
import { setUpTests } from 'react-native-reanimated';

setUpTests();

jest.mock('expo-localization', () => {
  const locales = [{ languageTag: 'en-US', languageCode: 'en' }];
  return { getLocales: () => locales, useLocales: () => locales };
});
