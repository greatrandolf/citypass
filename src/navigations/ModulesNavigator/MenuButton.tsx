import { useNavigation } from 'expo-router';
import { DrawerActions } from 'expo-router/react-navigation';

import { IconButton } from '@packages/ui/IconButton';

import { HeaderSeal } from '@/components/AppHeader';
import { useAuth } from '@/hooks/use-auth';
import { canScan, canSweep } from '@/services';

/**
 * The `AppHeader` leading slot of the module screens: "Open menu" for users with both modules
 * (plan M3); otherwise the city seal, which is what `AppHeader` shows by default, so single-module
 * screens look exactly as before.
 */
export function MenuButton() {
  const { session } = useAuth();
  const navigation = useNavigation();
  const roles = session?.user.roles;
  if (!(canScan(roles) && canSweep(roles))) return <HeaderSeal />;
  return (
    <IconButton
      icon="menu"
      label="Open menu"
      variant="header"
      // Bubbles up to the modules drawer from any nested stack or tab.
      onPress={() => navigation.dispatch(DrawerActions.openDrawer())}
      testID="open-menu"
    />
  );
}
