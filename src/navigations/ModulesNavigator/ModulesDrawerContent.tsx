import { router, type Href } from 'expo-router';
import { useDrawerStatus, type DrawerContentComponentProps } from 'expo-router/drawer';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@packages/ui/Icon';

import { Typography } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import { canScan, canSweep, vendorLandingPath } from '@/services';

import { styles } from './styles';

export const MODULE_LABELS = { scanner: 'Vendor Management', sweepers: 'Street Sweepers' } as const;

type ModuleItem = { route: '(scanner)' | 'sweepers'; label: string; icon: IconName; href: Href };

/** Vendor Management opens on its first tab for the user: the Scanner, or CI Location for CI-only users. */
function moduleItems(vendorHref: Href): readonly ModuleItem[] {
  return [
    { route: '(scanner)', label: MODULE_LABELS.scanner, icon: 'qr-code-scanner', href: vendorHref },
    { route: 'sweepers', label: MODULE_LABELS.sweepers, icon: 'route', href: '/sweepers' },
  ];
}

/** The modules drawer (users with both modules): who is signed in, then the two modules with the active one marked. */
export function ModulesDrawerContent({ state, navigation }: DrawerContentComponentProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const roles = session?.user.roles;
  const active = state.routes[state.index]?.name;
  // react-native-drawer-layout hides the closed drawer only on native; on web it stays off-screen but
  // focusable and readable, so the closed drawer hides itself and its items leave the tab order.
  const closed = useDrawerStatus() === 'closed';
  // Single-module users can never open the drawer (no button, no swipe), so it stays empty for them.
  if (!(canScan(roles) && canSweep(roles))) return null;

  return (
    <View
      style={[styles.content, { paddingTop: insets.top + 16, backgroundColor: theme.surfaceContainerLowest }]}
      aria-hidden={closed}
      testID="modules-drawer">
      <View style={styles.identity}>
        <Text style={[Typography.labelSm, { color: theme.onSurfaceVariant }]}>Signed in as</Text>
        <Text style={[Typography.titleLgDisplay, { color: theme.onSurface }]}>{session?.user.name ?? ''}</Text>
      </View>
      <View style={styles.items} accessibilityRole="menu">
        {moduleItems(vendorLandingPath(roles)).map((item) => {
          const selected = item.route === active;
          return (
            <Pressable
              key={item.route}
              accessibilityRole="button"
              accessibilityLabel={item.label}
              aria-selected={selected}
              tabIndex={closed ? -1 : 0}
              onPress={() => {
                navigation.closeDrawer();
                if (!selected) router.navigate(item.href);
              }}
              style={({ pressed }) => [
                styles.item,
                { backgroundColor: selected ? theme.secondaryContainer : pressed ? theme.surfaceContainerHigh : 'transparent' },
              ]}
              testID={`module-${item.route === 'sweepers' ? 'sweepers' : 'scanner'}`}>
              <Icon name={item.icon} size={22} color={selected ? theme.onSecondaryContainer : theme.onSurfaceVariant} />
              <Text style={[Typography.labelLg, styles.itemLabel, { color: selected ? theme.onSecondaryContainer : theme.onSurface }]}>
                {item.label}
              </Text>
              {selected ? <Icon name="check" size={18} color={theme.onSecondaryContainer} /> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
