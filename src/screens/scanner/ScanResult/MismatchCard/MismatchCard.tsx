import { Pressable, Text, View } from 'react-native';

import { Card } from '@packages/ui/Card';
import { Icon } from '@packages/ui/Icon';

import { VendorPhoto } from '@/components/VendorPhoto';
import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { ScanVendor } from '@/services';

import { OWNER_PHOTO_SIZE, styles } from './styles';

export type MismatchCardProps = {
  /** The Vendor ID the inspector typed from the printed card. */
  printedId: string | null;
  /** The QR code's registered owner (scanner-safe summary). */
  owner: ScanVendor;
  /** Opens the owner's read-only Vendor profile. */
  onOpenOwner: () => void;
};

/** `id-mismatch`: the typed printed ID, and the account the QR code actually belongs to. */
export function MismatchCard({ printedId, owner, onOpenOwner }: MismatchCardProps) {
  const theme = useTheme();
  return (
    <Card compact style={styles.card} testID="mismatch-card">
      <View style={styles.section}>
        <Text style={[Typography.labelMd, { color: theme.onSurfaceVariant }]}>Printed Vendor ID</Text>
        <Text style={[Typography.monoMd, styles.tabular, { color: theme.error }]} testID="mismatch-printed-id">
          {printedId ?? '—'}
        </Text>
      </View>
      <View style={[styles.divider, { borderTopColor: theme.outlineVariant }]}>
        <Text style={[Typography.labelMd, { color: theme.onSurfaceVariant }]}>This QR code belongs to</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`View account of ${owner.fullName}`}
          accessibilityHint="Opens the vendor profile"
          onPress={onOpenOwner}
          style={({ pressed }) => [
            styles.owner,
            {
              backgroundColor: pressed ? theme.surfaceContainer : theme.surfaceContainerLow,
              borderColor: theme.outlineVariant,
            },
          ]}
          testID="mismatch-owner">
          <VendorPhoto
            key={owner.photoPath ?? owner.id}
            name={owner.fullName}
            photoPath={owner.photoPath}
            borderColor={theme.outlineVariant}
            size={OWNER_PHOTO_SIZE}
            testID="owner-photo"
          />
          <View style={styles.ownerText}>
            <Text numberOfLines={2} style={[Typography.titleMd, { color: theme.onSurface }]}>
              {owner.fullName}
            </Text>
            <Text numberOfLines={1} style={[Typography.monoSm, styles.tabular, { color: theme.primary }]}>
              {owner.id}
            </Text>
          </View>
          <Icon name="chevron-right" size={24} color={theme.onSurfaceVariant} />
        </Pressable>
      </View>
    </Card>
  );
}
