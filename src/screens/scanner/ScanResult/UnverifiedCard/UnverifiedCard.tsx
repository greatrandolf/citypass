import { Text, View } from 'react-native';

import { Card } from '@packages/ui/Card';
import { Icon } from '@packages/ui/Icon';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { PassStatus, ScanMethod } from '@/services';
import { unverifiedContent } from '@/utils/scan-status';

import { styles } from './styles';

export type UnverifiedCardProps = { checkedId: string | null; status: PassStatus; method: ScanMethod };

/** Shown when no vendor matched (not-registered or tampered): the ID that was checked, if readable. */
export function UnverifiedCard({ checkedId, status, method }: UnverifiedCardProps) {
  const theme = useTheme();
  const content = unverifiedContent(status, method);
  return (
    <Card compact style={styles.card} testID="unverified-card">
      <View style={styles.top}>
        <View style={[styles.iconTile, { backgroundColor: theme.errorContainer }]}>
          <Icon name="no-accounts" size={28} color={theme.error} />
        </View>
        <View style={styles.titles}>
          <Text style={[Typography.titleMdDisplay, { color: theme.onSurface }]}>{content.title}</Text>
          <Text style={[Typography.monoSm, styles.tabular, { color: theme.error }]}>{`ID: ${checkedId ?? 'not genuine'}`}</Text>
        </View>
      </View>
      <View style={[styles.note, { backgroundColor: theme.surfaceContainerLow, borderColor: theme.outlineVariant }]}>
        <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>{content.note}</Text>
      </View>
    </Card>
  );
}
