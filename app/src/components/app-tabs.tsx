import { NativeTabs } from 'expo-router/native-tabs';
import { StyleSheet, View } from 'react-native';

import { ActiveSessionBar } from '@/features/workouts/active-session-bar';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';
import { isTabAvailable, TABS } from '@/navigation/tabs';

export default function AppTabs() {
  const theme = useTheme();
  const t = useT();

  return (
    <View style={styles.flex}>
      <NativeTabs
        backgroundColor={theme.backgroundElement}
        tintColor={theme.brand}
        indicatorColor={theme.brandSoft}
        iconColor={{ default: theme.textSecondary, selected: theme.brand }}
        labelStyle={{ default: { color: theme.textSecondary }, selected: { color: theme.brand } }}>
        {/* Every tab route gets a trigger; one this build does not offer is `hidden`, so its route file never shows as a tab. */}
        {TABS.map((tab) => (
          <NativeTabs.Trigger key={tab.name} name={tab.name} hidden={!isTabAvailable(tab)}>
            <NativeTabs.Trigger.Label>{t(tab.labelKey)}</NativeTabs.Trigger.Label>
            <NativeTabs.Trigger.Icon sf={tab.icon.ios} md={tab.icon.android} />
          </NativeTabs.Trigger>
        ))}
      </NativeTabs>
      <ActiveSessionBar />
    </View>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 } });
