import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge } from '@packages/ui/Badge';
import { Button } from '@packages/ui/Button';
import { Card } from '@packages/ui/Card';
import { Icon } from '@packages/ui/Icon';

import { AppHeader } from '@/components/AppHeader';
import { DocumentTitle } from '@/components/DocumentTitle';
import { Typography } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import { displayRoles, ROLE_LABELS } from '@/services';

import { styles } from './styles';

export const NO_MODULES_TITLE = 'No modules available yet';

/** Home for roles without Verifier screens (Street Sweepers, CCTO, admin-only): a placeholder and Sign out. */
export function NoModulesScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { session, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const user = session?.user;

  return (
    <View style={[styles.root, { backgroundColor: theme.surface }]}>
      <DocumentTitle title="Home" />
      <AppHeader title="CityPass Verifier" subtitle="Cebu City" />
      <ScrollView style={styles.root} contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.column}>
          <Card compact style={styles.card} testID="no-modules-card">
            <View style={[styles.iconWrap, { backgroundColor: theme.surfaceContainerHigh }]}>
              <Icon name="apps" size={32} color={theme.primary} />
            </View>
            <Text accessibilityRole="header" style={[Typography.headlineMd, styles.center, { color: theme.onSurface }]}>
              {NO_MODULES_TITLE}
            </Text>
            <Text style={[Typography.titleMd, styles.center, { color: theme.onSurface }]}>{user?.name ?? ''}</Text>
            <View style={styles.roles}>
              {displayRoles(user?.roles ?? []).map((role) => (
                <Badge key={role} label={ROLE_LABELS[role]} accessibilityLabel={`Role: ${ROLE_LABELS[role]}`} />
              ))}
            </View>
            <Text style={[Typography.bodyMd, styles.center, { color: theme.onSurfaceVariant }]}>
              Your account is set up, but the Verifier has no screens for your role yet. Contact your administrator if
              you think you should have access.
            </Text>
          </Card>
          <Button
            label="Sign out"
            loadingLabel="Signing out"
            icon="logout"
            variant="danger-outline"
            loading={signingOut}
            onPress={() => {
              setSigningOut(true);
              void signOut();
            }}
            fullWidth
            testID="sign-out"
          />
        </View>
      </ScrollView>
    </View>
  );
}
