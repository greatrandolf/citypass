import { Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Typography, type ColorPalette } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { styles } from './styles';

export type BadgeVariant = 'success' | 'warning' | 'error' | 'numeric' | 'neutral';

export type BadgeProps = {
  label: string;
  variant?: BadgeVariant;
  /** Leading status dot (the reference's "Printer Ready" badge). */
  dot?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

function badgeColors(variant: BadgeVariant, t: ColorPalette) {
  switch (variant) {
    case 'success':
      return { bg: t.successContainer, fg: t.onSuccessContainer, dot: t.success };
    case 'warning':
      return { bg: t.warningContainer, fg: t.onWarningContainer, dot: t.warning };
    case 'error':
      return { bg: t.errorContainer, fg: t.onErrorContainer, dot: t.error };
    case 'numeric':
      return { bg: t.primary, fg: t.onPrimary, dot: t.onPrimary };
    case 'neutral':
      return { bg: t.surfaceContainerHigh, fg: t.onSurfaceVariant, dot: t.outline };
  }
}

export function Badge({ label, variant = 'neutral', dot, accessibilityLabel, style, testID }: BadgeProps) {
  const theme = useTheme();
  const c = badgeColors(variant, theme);
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="text"
      accessibilityLabel={accessibilityLabel ?? label}
      style={[styles.base, variant === 'numeric' && styles.numeric, { backgroundColor: c.bg }, style]}>
      {dot ? <View style={[styles.dot, { backgroundColor: c.dot }]} /> : null}
      <Text style={[Typography.labelSm, styles.label, { color: c.fg }]}>{label}</Text>
    </View>
  );
}
