import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { ActivityIndicator, FlatList, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Banner } from '@packages/ui/Banner';
import { Button } from '@packages/ui/Button';
import { Icon } from '@packages/ui/Icon';
import { IconButton } from '@packages/ui/IconButton';

import { AppHeader } from '@/components/AppHeader';
import { DocumentTitle } from '@/components/DocumentTitle';
import { Typography } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useCheckInOutbox } from '@/hooks/use-check-in-outbox';
import { useNow } from '@/hooks/use-now';
import { useSweeperBoard } from '@/hooks/use-sweeper-board';
import { useTheme } from '@/hooks/use-theme';
import { MenuButton } from '@/navigations/ModulesNavigator';
import { canScan } from '@/services';

import { DistrictPicker } from './DistrictPicker';
import { OutboxBanner } from './OutboxBanner';
import { RouteRow } from './RouteRow';
import { styles } from './styles';

export const ROUTES_LOAD_ERROR = 'Could not load routes. Check your connection.';
export const ROUTES_REFRESH_ERROR = 'Could not refresh the routes. Showing the last loaded list.';

/**
 * Street Sweepers home (`/sweepers`): pick a district, see each route's cleaner, shift and status
 * (street-sweepers-v2 D3, computed on the phone as advice), and open a route to check in. Shows the
 * check-ins still waiting on this phone, and resends them whenever the list gains focus.
 */
export function RouteListScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const board = useSweeperBoard();
  const now = useNow();
  const outbox = useCheckInOutbox();
  const { ready: outboxReady, retryAll } = outbox;
  const sweeperOnly = !canScan(session?.user.roles);

  // Focus (and the outbox finishing its load while focused): resend what is waiting.
  useFocusEffect(
    useCallback(() => {
      if (outboxReady) void retryAll();
    }, [outboxReady, retryAll]),
  );

  const pendingRoutes = new Set(outbox.items.map((i) => i.routeId));
  const needsLocation = outbox.items.filter((i) => i.lastOutcome === 'fixable');
  const needsLocationRoutes = new Set(needsLocation.map((i) => i.routeId));
  const firstLoad = board.status !== 'ready';

  const header = (
    <View style={styles.headerBlock}>
      {outbox.notice ? <Banner variant="info" message={outbox.notice} onDismiss={outbox.dismissNotice} testID="outbox-notice" /> : null}
      {outbox.rejections.map((r) => (
        <Banner
          key={r.id}
          variant="error"
          title={`Check-in for Route ${r.routeNumber} was not accepted`}
          message={r.message}
          onDismiss={() => outbox.dismissRejection(r.id)}
        />
      ))}
      <OutboxBanner
        count={outbox.items.length}
        needsLocation={needsLocation.length}
        sending={outbox.sending.size > 0}
        onRetryAll={() => void retryAll()}
      />
      {board.refreshFailed ? <Banner variant="info" message={ROUTES_REFRESH_ERROR} testID="refresh-error" /> : null}
      {board.districts.length > 0 ? (
        <DistrictPicker districts={board.districts} selectedId={board.districtId} onSelect={board.selectDistrict} />
      ) : null}
    </View>
  );

  const empty =
    board.status === 'loading' ? (
      <View style={styles.empty} accessibilityLiveRegion="polite" testID="routes-loading">
        <ActivityIndicator color={theme.primary} />
        <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>Loading routes…</Text>
      </View>
    ) : board.status === 'error' ? (
      <Banner variant="error" message={ROUTES_LOAD_ERROR} testID="routes-error">
        <Button label="Retry" icon="refresh" variant="outline" size="sm" onPress={() => void board.refresh()} style={styles.retry} />
      </Banner>
    ) : (
      <View style={styles.empty} testID="routes-empty">
        <Icon name="route" size={40} color={theme.onSurfaceVariant} />
        <Text style={[Typography.titleMdDisplay, { color: theme.onSurface }]}>
          {board.districts.length === 0 ? 'No districts yet' : 'No routes in this district yet'}
        </Text>
        <Text style={[Typography.bodyMd, styles.center, { color: theme.onSurfaceVariant }]}>
          Routes appear here once staff add them in the CityPass portal.
        </Text>
      </View>
    );

  return (
    <View style={[styles.root, { backgroundColor: theme.surface }]} testID="route-list-screen">
      <DocumentTitle title="Street Sweepers" />
      <AppHeader
        title="Street Sweepers"
        subtitle="Route check-ins"
        leading={<MenuButton />}
        trailing={
          sweeperOnly ? (
            <IconButton
              icon="account-circle"
              label="Account"
              variant="header"
              role="link"
              onPress={() => router.push('/sweepers/account')}
              testID="open-account"
            />
          ) : null
        }
      />
      <FlatList
        data={firstLoad ? [] : board.routes}
        keyExtractor={(r) => r.id}
        renderItem={({ item }) => (
          <RouteRow
            route={item}
            assignments={board.assignments}
            cleaners={board.cleaners}
            now={now}
            pending={pendingRoutes.has(item.id)}
            needsLocation={needsLocationRoutes.has(item.id)}
            onPress={() => router.push({ pathname: '/sweepers/check-in/[routeId]', params: { routeId: item.id } })}
          />
        )}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ItemSeparatorComponent={Separator}
        refreshing={board.refreshing}
        onRefresh={() => void board.refresh()}
        style={styles.root}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 16 }]}
        testID="route-list"
      />
    </View>
  );
}

function Separator() {
  return <View style={styles.separator} />;
}
