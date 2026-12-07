import {
  Nunito_600SemiBold,
  Nunito_700Bold,
  Nunito_800ExtraBold,
  Nunito_900Black,
} from '@expo-google-fonts/nunito';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, type Theme } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { AlertHost } from '@/components/alert-host';
import { RepositoriesProvider } from '@/db/repositories-context';
import { palette } from '@/design/tokens';
import { AccountProvider, useAccount } from '@/features/account/account-provider';
import { useT } from '@/i18n';
import { QueryProvider } from '@/services/query-provider';

SplashScreen.preventAutoHideAsync();

/** Stack headers and screen backgrounds use the cream and sage palette instead of the stock white and black. */
function navigationTheme(scheme: 'light' | 'dark'): Theme {
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const p = palette[scheme];
  return {
    ...base,
    colors: { ...base.colors, primary: p.brand, background: p.background, card: p.backgroundElement, text: p.text, border: p.border },
  };
}

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const [fontsLoaded, fontError] = useFonts({
    Nunito_600SemiBold,
    Nunito_700Bold,
    Nunito_800ExtraBold,
    Nunito_900Black,
  });
  // The splash stays up until the fonts settle; on a font error the app falls back to system fonts.
  const fontsSettled = fontsLoaded || fontError != null;
  if (!fontsSettled) return null;
  return (
    <ThemeProvider value={navigationTheme(colorScheme === 'dark' ? 'dark' : 'light')}>
      <QueryProvider>
        <AccountProvider>
          <RepositoriesProvider>
            <RootStack />
            <AlertHost />
          </RepositoriesProvider>
        </AccountProvider>
      </QueryProvider>
    </ThemeProvider>
  );
}

/** Route guards: signed out → auth, signed in without profile → onboarding, otherwise the app. */
function RootStack() {
  const t = useT();
  const { state } = useAccount();
  const kind = state.kind;

  // Where a guarded screen sends the user. Explicit because on the web the current URL can be any screen.
  const home =
    kind === 'ready'
      ? '/'
      : kind === 'needs-onboarding'
        ? '/onboarding'
        : kind === 'offline'
          ? '/account-offline'
          : '/sign-in';

  useEffect(() => {
    if (kind !== 'loading') SplashScreen.hideAsync();
  }, [kind]);

  // Mount routes only once the account state is known: guards evaluated while loading would redirect the
  // opened URL (web reload, native cold-start deep link) away before it can be shown. The splash covers this.
  if (kind === 'loading') return null;

  return (
    <Stack>
      <Stack.Protected redirectTo={home} guard={kind === 'ready'}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: t('tabs.home') }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="team" options={{ title: t('team.title') }} />
        {/* Feature stacks; each directory owns its _layout.tsx (docs/planning/IMPLEMENTATION_PLAN.md execution DAG). */}
        <Stack.Screen name="training" options={{ headerShown: false }} />
        <Stack.Screen name="insights" options={{ headerShown: false }} />
        <Stack.Screen name="coach-draft" options={{ headerShown: false }} />
        <Stack.Screen name="social" options={{ headerShown: false }} />
        <Stack.Screen name="sync-status" options={{ title: 'Sync status' }} />
      </Stack.Protected>
      <Stack.Protected redirectTo={home} guard={kind === 'signed-out'}>
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected redirectTo={home} guard={kind === 'needs-onboarding'}>
        <Stack.Screen name="onboarding" options={{ title: 'Set up your profile' }} />
      </Stack.Protected>
      <Stack.Protected redirectTo={home} guard={kind === 'offline'}>
        <Stack.Screen name="account-offline" options={{ title: 'Offline' }} />
      </Stack.Protected>
      <Stack.Protected redirectTo={home} guard={kind !== 'signed-out'}>
        <Stack.Screen name="reset-password" options={{ title: 'New password' }} />
      </Stack.Protected>
      <Stack.Screen name="auth/callback" options={{ title: 'Signing in' }} />
      <Stack.Screen name="dev/verify" options={{ title: 'M0 verification' }} />
    </Stack>
  );
}
