import { Pressable, Text, View } from 'react-native';

import { Icon } from '@packages/ui/Icon';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { ScanResult } from '@/services';
import { formatTime } from '@/utils/dates';
import { historyTitle, statusContent } from '@/utils/scan-status';

import { toneColors } from '@/utils/status-colors';
import { styles } from './styles';

export type HistoryRowProps = { result: ScanResult; onPress: () => void };

export function HistoryRow({ result, onPress }: HistoryRowProps) {
  const theme = useTheme();
  const content = statusContent(result);
  const c = toneColors(content.tone, theme);
  const title = historyTitle(result);
  const time = formatTime(result.checkedAt) ?? '';
  const id = result.vendor ? result.vendor.id : result.checkedId;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${content.label}${id && id !== title ? `, ${id}` : ''}, ${time}`}
      accessibilityHint="Opens the verification result"
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: pressed ? theme.surfaceContainerLow : theme.surfaceContainerLowest, borderColor: theme.outlineVariant },
      ]}
      testID={`history-${result.scanId}`}>
      <View style={[styles.iconTile, { backgroundColor: c.container }]}>
        <Icon name={content.icon} size={22} color={c.accent} />
      </View>
      <View style={styles.body}>
        <Text numberOfLines={1} style={[Typography.titleMd, { color: theme.onSurface }]}>
          {title}
        </Text>
        <Text numberOfLines={1} style={[Typography.labelMd, { color: toneColors(content.labelTone, theme).accent }]}>
          {content.label}
        </Text>
        {id && id !== title ? (
          <Text numberOfLines={1} style={[Typography.monoSm, { color: theme.onSurfaceVariant }]}>
            {id}
          </Text>
        ) : null}
      </View>
      <Text style={[Typography.monoSm, styles.time, { color: theme.onSurfaceVariant }]}>{time}</Text>
    </Pressable>
  );
}
