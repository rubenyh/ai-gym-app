// Reanimated provides its own Jest setup (mocks worklets/native animation driver).
import { setUpTests } from 'react-native-reanimated';

setUpTests();

jest.mock('expo-localization', () => {
  const locales = [{ languageTag: 'en-US', languageCode: 'en' }];
  return { getLocales: () => locales, useLocales: () => locales };
});

jest.mock('lottie-react-native', () => {
  const { createElement } = require('react');
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: (props: Record<string, unknown>) => createElement(View, { testID: 'lottie', ...props }),
  };
});
