import { Pressable, Text, View } from 'react-native';

import { Badge } from '@packages/ui/Badge';
import { Icon } from '@packages/ui/Icon';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Assignment, Cleaner, SweeperRoute } from '@/services';
import { checkInWindow, formatAssignmentShift, formatMinute, liveAssignments, routeStatus, routeStatusText } from '@/utils/sweeper-schedule';

import { styles } from './styles';

export type RouteRowProps = {
  route: SweeperRoute;
  /** Active assignments (any route; filtered here). */
  assignments: readonly Assignment[];
  cleaners: Readonly<Record<string, Cleaner>>;
  /** Current time (ms). */
  now: number;
  /** An unsent check-in for this route is waiting on the phone. */
  pending: boolean;
  /** That check-in was rejected for its location: it needs a new fix from the check-in screen. */
  needsLocation?: boolean;
  onPress: () => void;
};

/** "Check-in open until 8:00 AM" while now is inside `[start − 15 min, end)` of a live assignment, else null. */
export function checkInOpenText(routeId: string, assignments: readonly Assignment[], now: Date): string | null {
  for (const a of liveAssignments(routeId, assignments, now)) {
    if (checkInWindow(a, now)) return `Check-in open until ${formatMinute(a.endMinute)}`;
  }
  return null;
}

/** One route: number and label, cleaner(s), shift(s), the D3 status as text, and whether check-in is open. */
export function RouteRow({ route, assignments, cleaners, now, pending, needsLocation = false, onPress }: RouteRowProps) {
  const theme = useTheme();
  const at = new Date(now);
  const live = liveAssignments(route.id, assignments, at);
  const names = [...new Set(live.map((a) => cleaners[a.cleanerId]?.fullName ?? a.cleanerId))];
  const cleanerText = names.length > 0 ? names.join('; ') : 'No cleaner assigned';
  const shiftText = live.map(formatAssignmentShift).join(' / ');
  const status = routeStatus(route, assignments, at);
  const statusText = routeStatusText(status);
  const openText = checkInOpenText(route.id, assignments, at);
  const title = `Route ${route.number} · ${route.label}`;
  const pendingText = needsLocation ? 'Check-in needs a new location' : pending ? 'Check-in not sent yet' : null;
  // Parts are joined into sentences; a part that already ends a sentence ("Jct.") gets no second period.
  const label = [title, cleanerText, shiftText, statusText, openText, pendingText]
    .filter((p): p is string => !!p)
    .reduce((acc, p) => (acc ? `${acc}${/[.!?]$/.test(acc) ? ' ' : '. '}${p}` : p), '');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Opens the check-in for this route"
      onPress={onPress}
      style={({ pressed }) => [
        styles.root,
        { backgroundColor: pressed ? theme.surfaceContainerHigh : theme.surfaceContainerLowest, borderColor: theme.outlineVariant },
      ]}
      testID={`route-row-${route.id}`}>
      <View style={styles.body}>
        <Text style={[Typography.titleMd, { color: theme.onSurface }]} numberOfLines={2}>
          {title}
        </Text>
        <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>{cleanerText}</Text>
        {shiftText ? <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>{shiftText}</Text> : null}
        <View style={styles.badges}>
          <Badge label={statusText} variant={status.kind === 'checked-in' ? 'success' : 'neutral'} dot testID={`route-status-${route.id}`} />
          {openText ? <Badge label={openText} variant="warning" testID={`route-open-${route.id}`} /> : null}
          {needsLocation ? <Badge label="Needs new location" variant="error" /> : pending ? <Badge label="Not sent yet" variant="error" /> : null}
        </View>
      </View>
      <Icon name="chevron-right" size={22} color={theme.onSurfaceVariant} />
    </Pressable>
  );
}
