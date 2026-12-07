import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge } from '@packages/ui/Badge';
import { Button } from '@packages/ui/Button';
import { Card } from '@packages/ui/Card';
import { Icon } from '@packages/ui/Icon';
import { IconButton } from '@packages/ui/IconButton';

import { AppHeader, HeaderSeal } from '@/components/AppHeader';
import { DocumentTitle } from '@/components/DocumentTitle';
import { VendorPhoto } from '@/components/VendorPhoto';
import { Typography } from '@/constants/theme';
import { useScanHistory } from '@/hooks/use-scan-history';
import { useTheme } from '@/hooks/use-theme';
import type { OwnerStatus, ScanVendor } from '@/services';
import { formatDisplayDate } from '@/utils/dates';
import { ownerStatusContent } from '@/utils/scan-status';

import { PROFILE_PHOTO_SIZE, styles } from './styles';

function goBack(scanId: string | undefined) {
  if (router.canGoBack()) router.back();
  else if (scanId) router.replace({ pathname: '/result/[scanId]', params: { scanId } });
  else router.replace('/');
}

function Row({ label, value }: { label: string; value: string }) {
  const theme = useTheme();
  return (
    <View style={styles.row}>
      <Text style={[Typography.labelMd, styles.rowLabel, { color: theme.onSurfaceVariant }]}>{label}</Text>
      <Text style={[Typography.bodyMd, styles.rowValue, { color: theme.onSurface }]}>{value}</Text>
    </View>
  );
}

/** The QR owner's scanner-safe details. No birth date, addresses or contact number exist here. */
function ProfileCard({ vendor, ownerStatus }: { vendor: ScanVendor; ownerStatus: OwnerStatus | undefined }) {
  const theme = useTheme();
  const badge = ownerStatus ? ownerStatusContent(ownerStatus) : null;
  return (
    <Card compact style={styles.card} testID="vendor-profile">
      <View style={styles.top}>
        <VendorPhoto
          key={vendor.photoPath ?? vendor.id}
          name={vendor.fullName}
          photoPath={vendor.photoPath}
          borderColor={theme.outlineVariant}
          size={PROFILE_PHOTO_SIZE}
          testID="profile-photo"
        />
        <View style={styles.identity}>
          <Text style={[Typography.monoMd, styles.tabular, { color: theme.primary }]}>{vendor.id}</Text>
          <Text accessibilityRole="header" style={[Typography.titleLgDisplay, { color: theme.onSurface }]}>
            {vendor.fullName}
          </Text>
          {badge ? (
            <Badge label={badge.label} variant={badge.variant} dot accessibilityLabel={`Pass status: ${badge.label}`} testID="owner-status" />
          ) : null}
        </View>
      </View>
      <View style={[styles.rows, { borderTopColor: theme.outlineVariant }]}>
        <Row label="Association" value={vendor.associationName || '—'} />
        <Row label="Business type" value={vendor.businessType || '—'} />
        <Row label={ownerStatus === 'expired' ? 'Expired On' : 'Valid Until'} value={formatDisplayDate(vendor.expiryDate) ?? '—'} />
      </View>
    </Card>
  );
}

/** `/vendor/[scanId]`: read-only profile of the account a scanned QR code belongs to. */
export function VendorProfileScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { scanId } = useLocalSearchParams<{ scanId: string }>();
  const { get } = useScanHistory();
  const result = scanId ? get(scanId) : undefined;
  const vendor = result?.vendor ?? null;

  return (
    <View style={[styles.root, { backgroundColor: theme.surface }]}>
      <DocumentTitle title="Vendor Profile" />
      <AppHeader
        title="Vendor Profile"
        subtitle="QR code owner"
        leading={
          <IconButton
            icon="arrow-back"
            label="Back to Result"
            variant="header"
            onPress={() => goBack(vendor ? scanId : undefined)}
            style={styles.back}
            testID="profile-back"
          />
        }
        trailing={<HeaderSeal size={32} />}
      />
      <ScrollView style={styles.root} contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.column}>
          {vendor ? (
            <>
              <ProfileCard vendor={vendor} ownerStatus={result?.ownerStatus} />
              <Text style={[Typography.labelSm, styles.note, { color: theme.onSurfaceVariant }]}>
                Registered owner of the scanned QR code. Read-only.
              </Text>
            </>
          ) : (
            <Card compact style={styles.missing} testID="profile-missing">
              <Icon name="no-accounts" size={32} color={theme.onSurfaceVariant} />
              <Text style={[Typography.titleMd, styles.center, { color: theme.onSurface }]}>This scan is no longer available.</Text>
              <Text style={[Typography.bodyMd, styles.center, { color: theme.onSurfaceVariant }]}>
                Results are kept only until you sign out or reload the app.
              </Text>
              <Button label="Back to Scanner" icon="qr-code-scanner" variant="outline" onPress={() => router.dismissTo('/')} fullWidth />
            </Card>
          )}
        </View>
      </ScrollView>
    </View>
  );
}
