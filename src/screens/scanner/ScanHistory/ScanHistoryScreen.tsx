import { router } from 'expo-router';
import { FlatList, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@packages/ui/Icon';

import { AppHeader } from '@/components/AppHeader';
import { DocumentTitle } from '@/components/DocumentTitle';
import { Typography } from '@/constants/theme';
import { useScanHistory } from '@/hooks/use-scan-history';
import { useTheme } from '@/hooks/use-theme';
import { MenuButton } from '@/navigations/ModulesNavigator';

import { HistoryRow } from './HistoryRow';
import { ReportOutboxBanner } from './ReportOutboxBanner';
import { styles } from './styles';

/** Results tab: this session's checks, newest first, under any reports not sent yet (inspector-reports-log D10). */
export function ScanHistoryScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { results } = useScanHistory();
  return (
    <View style={[styles.root, { backgroundColor: theme.surface }]}>
      <DocumentTitle title="Results" />
      <AppHeader title="Scan Results" subtitle="This session" leading={<MenuButton />} />
      <FlatList
        data={results}
        keyExtractor={(r) => r.scanId}
        renderItem={({ item }) => (
          <HistoryRow
            result={item}
            onPress={() => router.push({ pathname: '/result/[scanId]', params: { scanId: item.scanId, from: 'results' } })}
          />
        )}
        style={styles.root}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 16 }]}
        ItemSeparatorComponent={Separator}
        ListHeaderComponent={ReportOutboxBanner}
        ListEmptyComponent={
          <View style={styles.empty} testID="history-empty">
            <Icon name="fact-check" size={40} color={theme.onSurfaceVariant} />
            <Text style={[Typography.titleMdDisplay, { color: theme.onSurface }]}>No scans yet</Text>
            <Text style={[Typography.bodyMd, styles.center, { color: theme.onSurfaceVariant }]}>
              Scanned and checked IDs appear here until you sign out.
            </Text>
          </View>
        }
      />
    </View>
  );
}

function Separator() {
  return <View style={styles.separator} />;
}
