import { ActivityIndicator, Text, View } from 'react-native';

import { Button } from '@packages/ui/Button';
import { Icon } from '@packages/ui/Icon';

import { Typography } from '@/constants/theme';
import { LOCATION_MESSAGES, type LocationState } from '@/hooks/use-location-fix';
import { useTheme } from '@/hooks/use-theme';
import { CAN_OPEN_SETTINGS, type LatLng } from '@/services';
import { pointInPolygon } from '@/utils/geo';
import { accuracyText, fixAgeText, fixProblem, FIX_PROBLEM_MESSAGES, type LocationFix } from '@/utils/location-fix';

import { styles } from './styles';

export type LocationPanelProps = {
  state: LocationState;
  fix: LocationFix | null;
  /** The route polygon, for the inside / outside advice. */
  polygon: readonly LatLng[];
  /** Current time (ms). */
  now: number;
  onRetry: () => void;
  onOpenSettings: () => void;
};

export const INSIDE_TEXT = 'Inside the route area';
export const OUTSIDE_TEXT = 'Outside the route area';

/**
 * Location for the check-in: permission and services problems with a way out, then the live
 * accuracy, the fix age and whether the fix is inside the route (advice only; the server decides).
 */
export function LocationPanel({ state, fix, polygon, now, onRetry, onOpenSettings }: LocationPanelProps) {
  const theme = useTheme();

  const problem = (text: string, actions: 'settings' | 'retry' | 'both' | 'allow-settings') => (
    <View style={styles.problem}>
      <Text accessibilityRole="alert" style={[Typography.bodyMd, { color: theme.onSurface }]}>
        {text}
      </Text>
      <View style={styles.actions}>
        {actions === 'allow-settings' ? <Button label="Allow location" icon="my-location" variant="tonal" size="sm" onPress={onRetry} /> : null}
        {(actions === 'settings' || actions === 'both' || actions === 'allow-settings') && CAN_OPEN_SETTINGS ? (
          <Button label="Open settings" icon="settings" variant="outline" size="sm" onPress={onOpenSettings} />
        ) : null}
        {actions === 'retry' || actions === 'both' ? <Button label="Try again" icon="refresh" variant="outline" size="sm" onPress={onRetry} /> : null}
      </View>
    </View>
  );

  let body;
  switch (state.kind) {
    case 'unsupported':
      body = <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>Check-ins are available in the Android app.</Text>;
      break;
    case 'checking':
      body = (
        <View style={styles.row}>
          <ActivityIndicator color={theme.primary} />
          <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>{LOCATION_MESSAGES.checking}</Text>
        </View>
      );
      break;
    case 'denied':
      body = problem(LOCATION_MESSAGES.denied, state.canAskAgain ? 'allow-settings' : 'settings');
      break;
    case 'coarse':
      body = problem(LOCATION_MESSAGES.coarse, 'both');
      break;
    case 'services-off':
      body = problem(LOCATION_MESSAGES.servicesOff, 'both');
      break;
    case 'error':
      body = problem(LOCATION_MESSAGES.error, 'retry');
      break;
    case 'watching': {
      if (!fix) {
        body = (
          <View style={styles.row}>
            <ActivityIndicator color={theme.primary} />
            <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>{FIX_PROBLEM_MESSAGES.waiting}</Text>
          </View>
        );
        break;
      }
      const issue = fixProblem(fix, now);
      const inside = pointInPolygon(fix, polygon);
      body = (
        <View style={styles.readout}>
          <Text style={[Typography.titleMd, { color: theme.onSurface }]} testID="location-accuracy">
            {accuracyText(fix.accuracyM)}
          </Text>
          <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>{fixAgeText(fix, now)}</Text>
          <Text style={[Typography.bodyMd, { color: inside ? theme.success : theme.onSurface }]} testID="location-advice">
            {inside ? INSIDE_TEXT : OUTSIDE_TEXT}
          </Text>
          {issue ? (
            <Text style={[Typography.bodyMd, { color: issue === 'mocked' ? theme.error : theme.onSurfaceVariant }]}>{FIX_PROBLEM_MESSAGES[issue]}</Text>
          ) : null}
        </View>
      );
      break;
    }
  }

  return (
    <View style={[styles.root, { backgroundColor: theme.surfaceContainerLowest, borderColor: theme.outlineVariant }]} testID="location-panel">
      <View style={styles.row}>
        <Icon name={state.kind === 'watching' ? 'my-location' : 'location-off'} size={20} color={theme.primary} />
        <Text style={[Typography.titleMd, { color: theme.onSurface }]}>Your location</Text>
      </View>
      <View accessibilityLiveRegion="polite">{body}</View>
    </View>
  );
}
