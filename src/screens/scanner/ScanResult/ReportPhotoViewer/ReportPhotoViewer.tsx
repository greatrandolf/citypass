import { Image } from 'expo-image';
import { useState } from 'react';
import { Modal, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@packages/ui/Button';
import { Icon } from '@packages/ui/Icon';
import { IconButton } from '@packages/ui/IconButton';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { ScanResult } from '@/services';
import { formatTime } from '@/utils/dates';
import { statusContent } from '@/utils/scan-status';
import { toneColors } from '@/utils/status-colors';

import { styles } from './styles';

export const PHOTO_PRIVACY_NOTE = 'This photo stays on this phone unless you tap Report.';
export const PHOTO_GONE_TEXT = 'The photo is no longer available.';

export type ReportPhotoViewerProps = {
  visible: boolean;
  /** Local file URI of the kept photo. */
  uri: string;
  result: ScanResult;
  onClose: () => void;
};

/**
 * Full-screen, read-only view of the captured ID-card photo kept for a reportable result
 * (scan-report-photo D4), with the result it belongs to. A core `Modal` (not a route), so leaving
 * the result screen stays the only way the photo is released. Android back closes it.
 */
export function ReportPhotoViewer({ visible, uri, result, onClose }: ReportPhotoViewerProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  // Keyed by URI: a replaced photo gets a fresh try.
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const content = statusContent(result);
  const tone = toneColors(content.tone, theme);
  const checkedAt = `Checked at ${formatTime(result.checkedAt) ?? '—'}`;
  const gone = failedUri === uri;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent testID="report-photo-viewer">
      <View style={[styles.root, { backgroundColor: theme.surface, paddingTop: insets.top + 8 }]}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={[Typography.titleLgDisplay, styles.headerTitle, { color: theme.onSurface }]}>
            Captured photo
          </Text>
          <IconButton icon="close" label="Close photo" variant="outline" onPress={onClose} style={styles.close} testID="close-photo" />
        </View>
        <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 16 }]}>
          <View style={styles.column}>
            <View
              accessible
              accessibilityLabel={`${content.title}. ${content.label}. ${checkedAt}`}
              style={[styles.status, { backgroundColor: tone.container, borderColor: tone.accent }]}
              testID="viewer-status">
              <Icon name={content.icon} size={24} color={tone.accent} />
              <View style={styles.statusBody}>
                <Text style={[Typography.titleMdDisplay, { color: tone.onContainer }]}>{content.title}</Text>
                <Text style={[Typography.labelMd, { color: tone.onContainer }]}>{content.label}</Text>
                <Text style={[Typography.labelSm, { color: tone.onContainer }]}>{checkedAt}</Text>
              </View>
            </View>
            <View style={[styles.frame, { backgroundColor: theme.inverseSurface }]}>
              {gone ? (
                <View style={styles.gone} testID="photo-gone">
                  <Icon name="photo" size={32} color={theme.inverseOnSurface} />
                  <Text accessibilityRole="alert" style={[Typography.bodyMd, styles.center, { color: theme.inverseOnSurface }]}>
                    {PHOTO_GONE_TEXT}
                  </Text>
                </View>
              ) : (
                <Image
                  source={{ uri }}
                  contentFit="contain"
                  // Privacy: never keep a cached copy after the store deletes the local file.
                  cachePolicy="none"
                  style={styles.photo}
                  accessible
                  accessibilityRole="image"
                  accessibilityLabel={`Captured photo of the ID card. Result: ${content.title}`}
                  onError={() => setFailedUri(uri)}
                  testID="report-photo"
                />
              )}
            </View>
            <Text style={[Typography.bodyMd, styles.center, { color: theme.onSurfaceVariant }]}>{PHOTO_PRIVACY_NOTE}</Text>
            {gone ? <Button label="Close" variant="outline" onPress={onClose} fullWidth testID="close-photo-gone" /> : null}
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}
