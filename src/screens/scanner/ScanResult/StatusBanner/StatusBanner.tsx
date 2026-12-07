import { Text, View } from 'react-native';

import { Icon } from '@packages/ui/Icon';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { StatusContent } from '@/utils/scan-status';

import { toneColors } from '@/utils/status-colors';
import { styles } from './styles';

/** The verdict: icon, title and text on the status colour. Announced as an alert. */
export function StatusBanner({ content }: { content: StatusContent }) {
  const theme = useTheme();
  const c = toneColors(content.tone, theme);
  return (
    <View
      accessible
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      accessibilityLabel={`${content.title}. ${content.text}`}
      style={[styles.root, { backgroundColor: c.container, borderColor: c.accent }]}
      testID={`status-${content.tone}`}>
      <Icon name={content.icon} size={28} color={c.accent} />
      <View style={styles.body}>
        <Text style={[Typography.titleLgDisplay, { color: c.onContainer }]}>{content.title}</Text>
        <Text style={[Typography.bodyMd, { color: c.onContainer }]}>{content.text}</Text>
      </View>
    </View>
  );
}
