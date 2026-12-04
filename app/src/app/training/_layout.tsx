import { Stack } from 'expo-router';

import { useT } from '@/i18n';

export default function TrainingLayout() {
  const t = useT();
  return (
    <Stack>
      <Stack.Screen name="catalog" options={{ title: 'Exercise catalog' }} />
      <Stack.Screen name="exercise" options={{ title: 'Exercise' }} />
      <Stack.Screen name="custom-exercise" options={{ title: 'Custom exercise' }} />
      <Stack.Screen name="routine/[id]" options={{ title: 'Routine' }} />
      <Stack.Screen name="program" options={{ title: 'Program' }} />
      <Stack.Screen name="session/[id]" options={{ title: t('header.workout') }} />
      <Stack.Screen name="summary/[id]" options={{ title: t('header.workoutSummary'), headerBackVisible: false, gestureEnabled: false }} />
      <Stack.Screen name="history/index" options={{ title: 'History' }} />
      <Stack.Screen name="history/[id]" options={{ title: 'Workout details' }} />
    </Stack>
  );
}
