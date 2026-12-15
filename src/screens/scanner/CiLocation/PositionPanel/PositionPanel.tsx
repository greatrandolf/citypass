import { ActivityIndicator, Linking, Text, View } from 'react-native';

import { Button } from '@packages/ui/Button';
import { Icon } from '@packages/ui/Icon';

import { Typography } from '@/constants/theme';
import type { LocationState } from '@/hooks/use-location-fix';
import { useTheme } from '@/hooks/use-theme';
import { CAN_OPEN_SETTINGS } from '@/services';
import { CI_FIX_MESSAGES, coordsText, fixReason, mapsUrl } from '@/utils/ci-location';
import { accuracyText, fixAgeText, type LocationFix } from '@/utils/location-fix';

import { styles } from './styles';

/** The `LOCATION_MESSAGES` patterns with CI wording. */
export const CI_POSITION_MESSAGES = {
  denied: 'Location is off for CityPass Verifier. Allow location to verify the store location.',
  coarse: 'Turn on precise location for CityPass Verifier.',
  servicesOff: 'Turn on location services to verify the store location.',
  error: 'Your location could not be read. Try again.',
  checking: 'Checking location…',
  unsupported: 'CI Location is available in the Android app.',
} as const;

export type PositionPanelProps = {
  state: LocationState;
  fix: LocationFix | null;
  /** Current time (ms). */
  now: number;
  onRetry: () => void;
  onOpenSettings: () => void;
};

/**
 * The inspector's live position for the pin: permission and services problems with a way out, then
 * the coordinates, the accuracy, the fix age, "Open in Maps", and why the fix cannot be used yet.
 */
export function PositionPanel({ state, fix, now, onRetry, onOpenSettings }: PositionPanelProps) {
  const theme = useTheme();

  const problem = (text: string, actions: 'settings' | 'retry' | 'both' | 'allow-settings') => (
    <View style={styles.problem}>
      <Text accessibilityRole="alert" style={[Typography.bodyMd, { color: theme.onSurface }]} testID="ci-position-problem">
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

  const waiting = (text: string) => (
    <View style={styles.row}>
      <ActivityIndicator color={theme.primary} />
      <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>{text}</Text>
    </View>
  );

  let body;
  switch (state.kind) {
    case 'unsupported':
      body = <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>{CI_POSITION_MESSAGES.unsupported}</Text>;
      break;
    case 'checking':
      body = waiting(CI_POSITION_MESSAGES.checking);
      break;
    case 'denied':
      body = problem(CI_POSITION_MESSAGES.denied, state.canAskAgain ? 'allow-settings' : 'settings');
      break;
    case 'coarse':
      body = problem(CI_POSITION_MESSAGES.coarse, 'both');
      break;
    case 'services-off':
      body = problem(CI_POSITION_MESSAGES.servicesOff, 'both');
      break;
    case 'error':
      body = problem(CI_POSITION_MESSAGES.error, 'retry');
      break;
    case 'watching': {
      if (!fix) {
        body = waiting(CI_FIX_MESSAGES.noFix);
        break;
      }
      const reason = fixReason(fix, now);
      body = (
        <View style={styles.readout}>
          <Text style={[Typography.titleMd, { color: theme.onSurface }]} testID="ci-position-accuracy">
            {accuracyText(fix.accuracyM)}
          </Text>
          <Text style={[Typography.monoSm, { color: theme.onSurface }]} testID="ci-position-coords">
            {coordsText(fix)}
          </Text>
          <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>{fixAgeText(fix, now)}</Text>
          {reason ? (
            <Text
              style={[Typography.bodyMd, { color: reason === CI_FIX_MESSAGES.mocked ? theme.error : theme.onSurfaceVariant }]}
              testID="ci-position-waiting">
              {reason}
            </Text>
          ) : (
            <Text style={[Typography.bodyMd, { color: theme.success }]} testID="ci-position-ready">
              GPS fix ready
            </Text>
          )}
          <Button
            label="Open in Maps"
            icon="open-in-new"
            variant="outline"
            size="sm"
            style={styles.inlineAction}
            accessibilityHint="Opens your current position in the Maps app"
            onPress={() => void Linking.openURL(mapsUrl(fix.lat, fix.lng))}
            testID="ci-position-maps"
          />
        </View>
      );
      break;
    }
  }

  return (
    <View style={[styles.root, { backgroundColor: theme.surfaceContainerLowest, borderColor: theme.outlineVariant }]} testID="ci-position-panel">
      <View style={styles.row}>
        <Icon name={state.kind === 'watching' ? 'my-location' : 'location-off'} size={20} color={theme.primary} />
        <Text style={[Typography.titleMd, { color: theme.onSurface }]}>Your position</Text>
      </View>
      <View accessibilityLiveRegion="polite">{body}</View>
    </View>
  );
}
