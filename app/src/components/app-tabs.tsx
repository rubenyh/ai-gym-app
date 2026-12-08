import { NativeTabs } from 'expo-router/native-tabs';
import { StyleSheet, View } from 'react-native';

import { ActiveSessionBar } from '@/features/workouts/active-session-bar';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';
import { TABS } from '@/navigation/tabs';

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
        {TABS.map((tab) => (
          <NativeTabs.Trigger key={tab.name} name={tab.name}>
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
