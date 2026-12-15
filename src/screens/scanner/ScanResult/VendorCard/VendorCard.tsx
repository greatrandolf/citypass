import { Text, View } from 'react-native';

import { Card } from '@packages/ui/Card';

import { VendorPhoto } from '@/components/VendorPhoto';
import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { ScanResult, ScanVendor } from '@/services';
import { formatDisplayDate } from '@/utils/dates';
import { checksumRow, expiryLabel, type StatusContent } from '@/utils/scan-status';

import { toneColors } from '@/utils/status-colors';
import { styles } from './styles';

export type VendorCardProps = {
  vendor: ScanVendor;
  result: Pick<ScanResult, 'status' | 'method'> & Pick<Partial<ScanResult>, 'locationVerified'>;
  content: StatusContent;
};

function Row({ label, value, valueColor, mono }: { label: string; value: string; valueColor: string; mono?: boolean }) {
  const theme = useTheme();
  return (
    <View style={styles.row}>
      <Text style={[Typography.labelMd, styles.rowLabel, { color: theme.onSurfaceVariant }]}>{label}</Text>
      <Text style={[mono ? Typography.monoSm : Typography.bodyMd, styles.rowValue, { color: valueColor }]}>{value}</Text>
    </View>
  );
}

/** Scanner-safe vendor details: photo, ID, name, status pill, association, business, expiry, checksum. */
export function VendorCard({ vendor, result, content }: VendorCardProps) {
  const theme = useTheme();
  const c = toneColors(content.tone, theme);
  // The pill follows the label (Pending CI is warning); the photo border and expiry keep the status tone.
  const pill = toneColors(content.labelTone, theme);
  const checksum = checksumRow(result.status, result.method);
  return (
    <Card compact style={styles.card} testID="vendor-card">
      <View style={styles.top}>
        <VendorPhoto key={vendor.photoPath ?? vendor.id} name={vendor.fullName} photoPath={vendor.photoPath} borderColor={c.accent} />
        <View style={styles.identity}>
          <Text style={[Typography.monoMd, styles.tabular, { color: theme.primary }]}>{vendor.id}</Text>
          <Text style={[Typography.titleLgDisplay, { color: theme.onSurface }]}>{vendor.fullName}</Text>
          <Text style={[Typography.labelSm, styles.pill, { backgroundColor: pill.container, color: pill.onContainer }]}>
            {content.label}
          </Text>
        </View>
      </View>
      <View style={[styles.rows, { borderTopColor: theme.outlineVariant }]}>
        <Row label="Association" value={vendor.associationName || '—'} valueColor={theme.onSurface} />
        <Row label="Business type" value={vendor.businessType || '—'} valueColor={theme.onSurface} />
        <Row
          label={expiryLabel(result.status)}
          value={formatDisplayDate(vendor.expiryDate) ?? '—'}
          valueColor={c.accent}
        />
        <Row label={checksum.label} value={checksum.value} valueColor={theme.primary} mono />
      </View>
    </Card>
  );
}
