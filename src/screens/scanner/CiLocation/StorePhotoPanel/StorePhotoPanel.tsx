import { Image } from 'expo-image';
import { Text, View } from 'react-native';

import { Button } from '@packages/ui/Button';
import { Icon } from '@packages/ui/Icon';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { styles } from './styles';

export type StorePhotoPanelProps = {
  /** Local URI of the storefront photo, or null. */
  photo: string | null;
  /** Save in flight: no new photo or retake. */
  disabled: boolean;
  error: string | null;
  /** Opens the full-screen store camera. */
  onStart: () => void;
  onRetake: () => void;
};

export const STORE_PHOTO_FAILED = 'The photo could not be taken. Try again.';

/**
 * The storefront photo: "Take storefront photo" opens the full-screen store camera (`StoreCamera`);
 * once a photo is kept, a thumbnail with "Retake".
 */
export function StorePhotoPanel({ photo, disabled, error, onStart, onRetake }: StorePhotoPanelProps) {
  const theme = useTheme();
  let body;
  if (photo) {
    body = (
      <View style={styles.preview}>
        <Image
          source={{ uri: photo }}
          style={styles.thumb}
          contentFit="cover"
          accessibilityLabel="Storefront photo"
          testID="ci-store-photo"
        />
        <Button label="Retake" icon="camera" variant="outline" size="sm" disabled={disabled} onPress={onRetake} style={styles.inlineAction} />
      </View>
    );
  } else {
    body = (
      <Button
        label="Take storefront photo"
        icon="storefront"
        variant="tonal"
        size="sm"
        disabled={disabled}
        onPress={onStart}
        style={styles.inlineAction}
        testID="ci-take-photo"
      />
    );
  }
  return (
    <View style={[styles.root, { backgroundColor: theme.surfaceContainerLowest, borderColor: theme.outlineVariant }]} testID="ci-photo-panel">
      <View style={styles.row}>
        <Icon name="storefront" size={20} color={theme.primary} />
        <Text style={[Typography.titleMd, { color: theme.onSurface }]}>Storefront photo</Text>
      </View>
      {error ? (
        <Text accessibilityRole="alert" style={[Typography.bodyMd, { color: theme.error }]}>
          {error}
        </Text>
      ) : null}
      {body}
    </View>
  );
}
