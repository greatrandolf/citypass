import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { InitialsAvatar } from '@packages/ui/InitialsAvatar';

import { scanService } from '@/services';

import { styles } from './styles';

/** The result card's photo size (large enough for the face check). */
export const DEFAULT_PHOTO_SIZE = 80;

export type VendorPhotoProps = {
  name: string;
  photoPath: string | null;
  borderColor: string;
  /** Outer size in px (default 80). */
  size?: number;
  testID?: string;
};

/**
 * Vendor photo for the face check; initials while the photo loads, when there is none, or on
 * failure. Render with `key={photoPath}` so a different photo starts from a clean state.
 */
export function VendorPhoto({ name, photoPath, borderColor, size = DEFAULT_PHOTO_SIZE, testID = 'vendor-photo' }: VendorPhotoProps) {
  const [url, setUrl] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    if (photoPath) {
      scanService.photoUrl(photoPath).then(
        (next) => {
          if (alive) setUrl(next);
        },
        () => {
          if (alive) setFailed(true);
        },
      );
    }
    return () => {
      alive = false;
    };
  }, [photoPath]);

  return (
    <View style={[styles.photo, { borderColor, width: size, height: size }]} testID={testID}>
      {!loaded ? <InitialsAvatar name={name} size={size - 4} style={styles.initials} /> : null}
      {url && !failed ? (
        <Image
          source={{ uri: url }}
          style={[styles.image, !loaded && styles.hidden]}
          contentFit="cover"
          accessibilityLabel={`Photo of ${name}`}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          testID={`${testID}-image`}
        />
      ) : null}
    </View>
  );
}
