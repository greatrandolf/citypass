import { Tabs } from 'expo-router/js-tabs';
import type { ColorValue } from 'react-native';

import { Icon, type IconName } from '@packages/ui/Icon';

import { Typography } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import { canUseCiLocation, canUseScanner, vendorLandingPath } from '@/services';

import { styles } from './styles';

function tabIcon(name: IconName) {
  function TabIcon({ color }: { color: ColorValue }) {
    // The navigator passes the active/inactive tint set below, always a string here.
    return <Icon name={name} size={24} color={typeof color === 'string' ? color : String(color)} />;
  }
  return TabIcon;
}

/**
 * Bottom tabs Scanner / CI Location / Results / Account (expo-router JavaScript tabs). CI Location
 * (ci-location-verification) sets a vendor's verified store location; the Scanner tab is unchanged.
 *
 * Tabs by role (ci-location-role D3): Scanner and Results need `inspector`, CI Location needs
 * `ciLocation`, Account is always shown. A protected-out tab leaves the tab bar, and opening it
 * (a deep link or a typed URL) redirects to the module's first tab (`vendorLandingPath`).
 */
export function ScannerTabs() {
  const theme = useTheme();
  const roles = useAuth().session?.user.roles;
  const scanner = canUseScanner(roles);
  const ci = canUseCiLocation(roles);
  const landing = vendorLandingPath(roles);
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
      <Tabs.Protected guard={scanner} redirectTo={landing}>
        <Tabs.Screen
          name="index"
          options={{ title: 'Scanner', tabBarIcon: tabIcon('qr-code-scanner'), tabBarButtonTestID: 'tab-scanner' }}
        />
      </Tabs.Protected>
      <Tabs.Protected guard={ci} redirectTo={landing}>
        <Tabs.Screen
          name="ci-location"
          options={{ title: 'CI Location', tabBarIcon: tabIcon('where-to-vote'), tabBarButtonTestID: 'tab-ci-location' }}
        />
      </Tabs.Protected>
      <Tabs.Protected guard={scanner} redirectTo={landing}>
        <Tabs.Screen
          name="results"
          options={{ title: 'Results', tabBarIcon: tabIcon('fact-check'), tabBarButtonTestID: 'tab-results' }}
        />
      </Tabs.Protected>
      <Tabs.Screen
        name="account"
        options={{ title: 'Account', tabBarIcon: tabIcon('account-circle'), tabBarButtonTestID: 'tab-account' }}
      />
    </Tabs>
  );
}
