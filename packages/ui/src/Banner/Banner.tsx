import type { ReactNode } from 'react';
import { Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { Icon } from '../Icon';
import { styles } from './styles';

export type BannerVariant = 'success' | 'error' | 'info' | 'warning';

export type BannerProps = {
  variant: BannerVariant;
  message: string;
  title?: string;
  /** Extra content under the message (e.g. a list of skipped rows). */
  children?: ReactNode;
  onDismiss?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export function Banner({ variant, message, title, children, onDismiss, style, testID }: BannerProps) {
  const t = useTheme();
  const colors =
    variant === 'success'
      ? { bg: t.successContainer, fg: t.onSuccessContainer, border: t.success, icon: 'check-circle' as const }
      : variant === 'error'
        ? { bg: t.errorContainer, fg: t.onErrorContainer, border: t.error, icon: 'error' as const }
        : variant === 'warning'
          ? { bg: t.warningContainer, fg: t.onWarningContainer, border: t.warning, icon: 'warning' as const }
          : { bg: t.surfaceContainerHigh, fg: t.onSurface, border: t.outlineVariant, icon: 'info' as const };
  return (
    <View
      testID={testID}
      // Errors interrupt; success, warning and info are announced politely (Android live region).
      accessibilityLiveRegion={variant === 'error' ? 'assertive' : 'polite'}
      style={[styles.root, { backgroundColor: colors.bg, borderColor: colors.border }, style]}>
      <Icon name={colors.icon} size={20} color={colors.fg} style={styles.icon} />
      <View style={styles.body}>
        {title ? <Text style={[Typography.titleMd, { color: colors.fg }]}>{title}</Text> : null}
        {/* The role sits on the message so action buttons inside the banner stay focusable. */}
        <Text accessibilityRole={variant === 'error' ? 'alert' : undefined} style={[Typography.bodyMd, { color: colors.fg }]}>
          {message}
        </Text>
        {children}
      </View>
      {onDismiss ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss message"
          onPress={onDismiss}
          style={({ pressed }) => [styles.dismiss, pressed && { backgroundColor: t.surfaceContainerHigh }]}>
          <Icon name="close" size={18} color={colors.fg} />
        </Pressable>
      ) : null}
    </View>
  );
}
