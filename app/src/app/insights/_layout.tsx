import { Stack } from 'expo-router';

import { useT } from '@/i18n';

export default function Layout() {
  const t = useT();
  return (
    <Stack>
      <Stack.Screen name="achievements" options={{ title: t('header.achievements') }} />
      <Stack.Screen name="body-weight" options={{ title: t('header.bodyWeight') }} />
      <Stack.Screen name="exercise/[key]" options={{ title: t('header.exercise') }} />
    </Stack>
  );
}
