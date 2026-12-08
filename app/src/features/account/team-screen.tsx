import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CoachCharacter, coachName, PetCharacter, petName } from '@/components/characters/characters';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Card, PressableButton, SegmentedControl } from '@/components/ui';
import { useLocalQuery, useRepositories } from '@/db/repositories-context';
import { borderWidth, spacing } from '@/design/tokens';
import { useProgressData } from '@/features/progress/use-progress-data';
import { useTheme } from '@/hooks/use-theme';
import { useT, type MessageKey } from '@/i18n';

const WHO = [0, 1, 2] as const;

/** "Tu equipo": pick the coach and the pet. Saved in account settings; level and XP never change. */
export function TeamScreen() {
  const t = useT();
  const theme = useTheme();
  const repos = useRepositories();
  const settings = useLocalQuery((r) => r.accountSettings.get(), []);
  const { progression } = useProgressData();
  const [tab, setTab] = useState<'coach' | 'pet'>('coach');
  const [coach, setCoach] = useState<number | null>(null);
  const [pet, setPet] = useState<number | null>(null);
  const chosen = { coach: coach ?? settings?.coachWho ?? 0, pet: pet ?? settings?.petWho ?? 0 };
  const isCoach = tab === 'coach';
  const who = isCoach ? chosen.coach : chosen.pet;
  const name = isCoach ? coachName(who) : petName(who);

  const save = () => {
    if (!settings) return;
    const { displayName, visibility, weightUnit, lengthUnit, timezone, weeklyGoals } = settings;
    const targetDays = weeklyGoals.at(-1)?.targetDays ?? 1;
    repos.accountSettings.save({ displayName, visibility, weightUnit, lengthUnit, timezone, targetDays, coachWho: chosen.coach, petWho: chosen.pet });
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const preview = (w: number, size: number) =>
    isCoach ? <CoachCharacter who={w} mood={size > 100 ? 'proud' : 'idle'} size={size} /> : <PetCharacter who={w} stage={progression.petStage} mood="happy" size={size} />;

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['left', 'right', 'bottom']}>
        <ScrollView contentContainerStyle={styles.content}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.lead}>
            {t('team.subtitle')}
          </ThemedText>
          <SegmentedControl
            accessibilityLabel={t('team.pickLabel')}
            options={[
              { value: 'coach', label: t('team.coach') },
              { value: 'pet', label: t('team.pet') },
            ]}
            value={tab}
            onChange={setTab}
          />
          <Card tone="soft" style={styles.hero}>
            {preview(who, 190)}
            <View style={styles.center}>
              <ThemedText style={styles.name}>{name}</ThemedText>
              <ThemedText type="smallBold" style={{ color: theme.brand }}>
                {t(`team.${tab}.${who}.tag` as MessageKey)}
              </ThemedText>
            </View>
            <ThemedText type="small" style={[styles.line, { backgroundColor: theme.backgroundElement }]}>
              {t(`team.${tab}.${who}.line` as MessageKey)}
            </ThemedText>
          </Card>
          <View accessibilityRole="radiogroup" accessibilityLabel={t('team.options')} style={styles.options}>
            {WHO.map((w) => {
              const on = w === who;
              const optionName = isCoach ? coachName(w) : petName(w);
              return (
                <Pressable
                  key={w}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={optionName}
                  onPress={() => (isCoach ? setCoach(w) : setPet(w))}
                  style={[
                    styles.option,
                    { backgroundColor: on ? theme.brandSoft : theme.backgroundElement, borderColor: on ? theme.brand : theme.border },
                  ]}>
                  {preview(w, 76)}
                  <ThemedText style={styles.optionName}>{optionName}</ThemedText>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
        <View style={[styles.footer, { backgroundColor: theme.background, borderTopColor: theme.border }]}>
          <PressableButton size="lg" label={t('team.choose', { name })} onPress={save} disabled={!settings} testID="team-save" />
        </View>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { gap: 14, padding: spacing.screenPhone, paddingTop: 14, width: '100%', maxWidth: 560, alignSelf: 'center' },
  lead: { marginBottom: 2 },
  hero: { alignItems: 'center', gap: 8, borderRadius: 24 },
  center: { alignItems: 'center', gap: 2 },
  name: { fontFamily: 'Nunito_900Black', fontSize: 24, lineHeight: 30, textAlign: 'center' },
  line: { alignSelf: 'stretch', padding: 12, paddingVertical: 10, borderRadius: 16, borderTopLeftRadius: 4 },
  options: { flexDirection: 'row', gap: 10 },
  option: { flex: 1, alignItems: 'center', gap: 2, paddingTop: 8, paddingBottom: 10, paddingHorizontal: 4, borderRadius: 18, borderWidth, borderBottomWidth: 5 },
  optionName: { fontFamily: 'Nunito_900Black', fontSize: 14, lineHeight: 20, textAlign: 'center' },
  footer: { paddingHorizontal: spacing.screenPhone, paddingTop: 12, paddingBottom: 14, borderTopWidth: borderWidth },
});
