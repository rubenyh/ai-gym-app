import { Stack } from 'expo-router';

import { useT } from '@/i18n';

export default function Layout() {
  const t = useT();
  return (
    <Stack>
      <Stack.Screen name="search" options={{ title: t('header.findPeople') }} />
      <Stack.Screen name="connections" options={{ title: t('header.followers') }} />
      <Stack.Screen name="post/[postId]" options={{ title: t('header.post') }} />
      <Stack.Screen name="profile/[handle]" options={{ title: t('header.profile') }} />
      <Stack.Screen name="publish/[sessionId]" options={{ title: t('header.shareWorkout') }} />
    </Stack>
  );
}
