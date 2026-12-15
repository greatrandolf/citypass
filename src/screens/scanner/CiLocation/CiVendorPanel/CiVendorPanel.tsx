import { Linking, Text, View } from 'react-native';

import { Button } from '@packages/ui/Button';
import { Card } from '@packages/ui/Card';
import { Icon } from '@packages/ui/Icon';

import { VendorPhoto } from '@/components/VendorPhoto';
import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { CiLocation } from '@/services';
import { mapsUrl, pinStatusText } from '@/utils/ci-location';
import { formatDisplayDate } from '@/utils/dates';

import { styles } from './styles';

export type CiVendorPanelProps = { data: CiLocation };

function Row({ label, value, color }: { label: string; value: string; color: string }) {
  const theme = useTheme();
  return (
    <View style={styles.row}>
      <Text style={[Typography.labelMd, styles.rowLabel, { color: theme.onSurfaceVariant }]}>{label}</Text>
      <Text style={[Typography.bodyMd, styles.rowValue, { color }]}>{value}</Text>
    </View>
  );
}

/**
 * The scanned vendor (VendorCard layout: photo, ID, name, association, business type, expiry) and
 * where its pin stands: none yet, set in the portal, or verified on site; with "Open in Maps".
 */
export function CiVendorPanel({ data }: CiVendorPanelProps) {
  const theme = useTheme();
  const { vendor, location, source, verification } = data;
  const verified = location !== null && source === 'on-site' && verification !== null;
  const expired = data.passStatus === 'expired';
  return (
    <Card compact style={styles.card} testID="ci-vendor-panel">
      <View style={styles.top}>
        <VendorPhoto
          key={vendor.photoPath ?? vendor.id}
          name={vendor.fullName}
          photoPath={vendor.photoPath}
          borderColor={theme.outlineVariant}
        />
        <View style={styles.identity}>
          <Text style={[Typography.monoMd, styles.tabular, { color: theme.primary }]}>{vendor.id}</Text>
          <Text style={[Typography.titleLgDisplay, { color: theme.onSurface }]}>{vendor.fullName}</Text>
        </View>
      </View>
      <View style={[styles.rows, { borderTopColor: theme.outlineVariant }]}>
        <Row label="Association" value={vendor.associationName || '—'} color={theme.onSurface} />
        <Row label="Business type" value={vendor.businessType || '—'} color={theme.onSurface} />
        <Row
          label={expired ? 'Expired' : 'Expires'}
          value={formatDisplayDate(vendor.expiryDate) ?? '—'}
          color={expired ? theme.error : theme.onSurface}
        />
      </View>
      <View style={[styles.pin, { backgroundColor: theme.surfaceContainerLow, borderColor: theme.outlineVariant }]} testID="ci-pin-status">
        <View style={styles.pinHeader}>
          <Icon name={verified ? 'where-to-vote' : location ? 'my-location' : 'location-off'} size={20} color={verified ? theme.success : theme.primary} />
          <Text style={[Typography.titleMd, { color: theme.onSurface }]}>Store location</Text>
        </View>
        <Text style={[Typography.bodyMd, { color: theme.onSurface }]} testID="ci-pin-text">
          {pinStatusText(location, source, verification)}
        </Text>
        {location ? (
          <Button
            label="Open in Maps"
            icon="open-in-new"
            variant="outline"
            size="sm"
            style={styles.inlineAction}
            accessibilityHint="Opens the saved pin in the Maps app"
            onPress={() => void Linking.openURL(mapsUrl(location.lat, location.lng))}
            testID="ci-pin-maps"
          />
        ) : null}
      </View>
    </Card>
  );
}
