import { Drawer } from 'expo-router/drawer';

import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import { canScan, canSweep, landingPath } from '@/services';

import { MODULE_LABELS, ModulesDrawerContent } from './ModulesDrawerContent';
import { styles } from './styles';

/** Narrow edge so a swipe on the check-in camera preview rarely opens the drawer (plan risks). */
const SWIPE_EDGE_WIDTH = 24;

/**
 * The signed-in module area (plan M3): an expo-router Drawer (SDK 58, bundled in expo-router) with
 * Vendor Management `(scanner)` and Street Sweepers `sweepers`, each guarded by its role. A guard
 * that fails sends the user to their landing path. The app keeps its own navy header, so the
 * drawer header is hidden; only users with both modules can swipe it open or see "Open menu".
 */
export function ModulesDrawer() {
  const theme = useTheme();
  const { session } = useAuth();
  const roles = session?.user.roles;
  const scan = canScan(roles);
  const sweep = canSweep(roles);
  const landing = landingPath(roles);

  return (
    <Drawer
      drawerContent={(props) => <ModulesDrawerContent {...props} />}
      screenOptions={{
        headerShown: false,
        swipeEnabled: scan && sweep,
        swipeEdgeWidth: SWIPE_EDGE_WIDTH,
        drawerType: 'front',
        drawerStyle: [styles.drawer, { backgroundColor: theme.surfaceContainerLowest }],
        overlayColor: theme.scrim,
        sceneStyle: { backgroundColor: theme.background },
      }}>
      <Drawer.Protected guard={scan} redirectTo={landing}>
        <Drawer.Screen name="(scanner)" options={{ title: MODULE_LABELS.scanner, drawerLabel: MODULE_LABELS.scanner }} />
      </Drawer.Protected>
      <Drawer.Protected guard={sweep} redirectTo={landing}>
        <Drawer.Screen name="sweepers" options={{ title: MODULE_LABELS.sweepers, drawerLabel: MODULE_LABELS.sweepers }} />
      </Drawer.Protected>
    </Drawer>
  );
}
