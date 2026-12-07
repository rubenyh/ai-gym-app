import { Stack } from 'expo-router';

import { useT } from '@/i18n';

export default function TrainingLayout() {
  const t = useT();
  return (
    <Stack>
      <Stack.Screen name="catalog" options={{ title: t('header.catalog') }} />
      <Stack.Screen name="exercise" options={{ title: t('header.exercise') }} />
      <Stack.Screen name="custom-exercise" options={{ title: t('header.customExercise') }} />
      <Stack.Screen name="routine/[id]" options={{ title: t('header.routine') }} />
      <Stack.Screen name="program" options={{ title: t('header.program') }} />
      <Stack.Screen name="session/[id]" options={{ title: t('header.workout') }} />
      <Stack.Screen name="summary/[id]" options={{ title: t('header.workoutSummary'), headerBackVisible: false, gestureEnabled: false }} />
      <Stack.Screen name="history/index" options={{ title: t('header.history') }} />
      <Stack.Screen name="history/[id]" options={{ title: t('header.workoutDetails') }} />
    </Stack>
  );
}
