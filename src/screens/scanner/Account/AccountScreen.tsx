import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge } from '@packages/ui/Badge';
import { Button } from '@packages/ui/Button';
import { Card } from '@packages/ui/Card';
import { InitialsAvatar } from '@packages/ui/InitialsAvatar';

import { AppHeader } from '@/components/AppHeader';
import { DocumentTitle } from '@/components/DocumentTitle';
import { Typography } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useCheckInOutbox } from '@/hooks/use-check-in-outbox';
import { useTheme } from '@/hooks/use-theme';
import { MenuButton } from '@/navigations/ModulesNavigator';
import { canSweep, canUseScanner, displayRoles, ROLE_LABELS } from '@/services';
import { signedOutPendingText } from '@/utils/check-in-outbox';

import { styles } from './styles';

export const SCANNER_SIGN_OUT_TEXT = "Signing out clears this session's scan results from the device.";
export const SWEEPER_SIGN_OUT_TEXT = 'Signing out keeps check-ins not sent yet on this phone.';
/** A CI Location user without the Scanner or Street Sweepers (ci-location-role): nothing is kept. */
export const CI_ONLY_SIGN_OUT_TEXT = 'Signing out keeps nothing on this phone.';

function signOutText(roles: Parameters<typeof canUseScanner>[0]): string {
  if (canUseScanner(roles)) return SCANNER_SIGN_OUT_TEXT;
  if (canSweep(roles)) return SWEEPER_SIGN_OUT_TEXT;
  return CI_ONLY_SIGN_OUT_TEXT;
}

/**
 * Account tab (and `/sweepers/account` for sweeper-only users): who is signed in, their role(s), and
 * Sign out. Street Sweepers users also see how many check-ins are still waiting to be sent.
 */
export function AccountScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { session, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const { items: unsent } = useCheckInOutbox();
  const user = session?.user;

  return (
    <View style={[styles.root, { backgroundColor: theme.surface }]}>
      <DocumentTitle title="Account" />
      <AppHeader title="Account" subtitle="CityPass Verifier" leading={<MenuButton />} />
      <ScrollView style={styles.root} contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.column}>
          <Card compact style={styles.card} testID="account-card">
            <View style={styles.identity}>
              <InitialsAvatar name={user?.name ?? ''} size={56} shape="circle" />
              <View style={styles.names}>
                <Text style={[Typography.titleLgDisplay, { color: theme.onSurface }]}>{user?.name ?? '—'}</Text>
                <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]} selectable>
                  {user?.email ?? ''}
                </Text>
              </View>
            </View>
            <View style={styles.roles}>
              {displayRoles(user?.roles ?? []).map((role) => (
                <Badge key={role} label={ROLE_LABELS[role]} variant="success" accessibilityLabel={`Role: ${ROLE_LABELS[role]}`} />
              ))}
            </View>
          </Card>
          {canSweep(user?.roles) && unsent.length > 0 ? (
            <Text style={[Typography.bodyMd, { color: theme.onSurface }]} accessibilityLiveRegion="polite" testID="unsent-note">
              {signedOutPendingText(unsent.length)}
            </Text>
          ) : null}
          <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]} testID="sign-out-note">
            {signOutText(user?.roles)}
          </Text>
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
