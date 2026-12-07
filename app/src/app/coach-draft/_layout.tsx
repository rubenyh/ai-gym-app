import { Stack } from 'expo-router';

import { useT } from '@/i18n';

export default function Layout() {
  const t = useT();
  return (
    <Stack>
      <Stack.Screen name="profile" options={{ title: t('draft.profileTitle') }} />
      <Stack.Screen name="[draftId]" options={{ title: t('draft.title') }} />
    </Stack>
  );
}
