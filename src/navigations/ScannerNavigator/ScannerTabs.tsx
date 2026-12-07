import { Tabs } from 'expo-router/js-tabs';
import type { ColorValue } from 'react-native';

import { Icon, type IconName } from '@packages/ui/Icon';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { styles } from './styles';

function tabIcon(name: IconName) {
  function TabIcon({ color }: { color: ColorValue }) {
    // The navigator passes the active/inactive tint set below, always a string here.
    return <Icon name={name} size={24} color={typeof color === 'string' ? color : String(color)} />;
  }
  return TabIcon;
}

/** Bottom tabs Scanner / Results / Account (expo-router JavaScript tabs). */
export function ScannerTabs() {
  const theme = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.onSurfaceVariant,
        tabBarStyle: [styles.bar, { backgroundColor: theme.surfaceContainerLowest, borderTopColor: theme.outlineVariant }],
        tabBarLabelStyle: Typography.labelSm,
        tabBarItemStyle: styles.item,
        sceneStyle: { backgroundColor: theme.background },
      }}>
      <Tabs.Screen
        name="index"
        options={{ title: 'Scanner', tabBarIcon: tabIcon('qr-code-scanner'), tabBarButtonTestID: 'tab-scanner' }}
      />
      <Tabs.Screen
        name="results"
        options={{ title: 'Results', tabBarIcon: tabIcon('fact-check'), tabBarButtonTestID: 'tab-results' }}
      />
      <Tabs.Screen
        name="account"
        options={{ title: 'Account', tabBarIcon: tabIcon('account-circle'), tabBarButtonTestID: 'tab-account' }}
      />
    </Tabs>
  );
}
