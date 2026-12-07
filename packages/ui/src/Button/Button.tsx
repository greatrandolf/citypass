import { ActivityIndicator, Pressable, Text, type StyleProp, type ViewStyle } from 'react-native';

import { Typography, type ColorPalette } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { Icon, type IconName } from '../Icon';
import { styles } from './styles';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'tonal' | 'text' | 'warning' | 'danger' | 'danger-outline' | 'header';

export type ButtonProps = {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: 'md' | 'sm';
  icon?: IconName;
  loading?: boolean;
  /** Accessible name while loading (e.g. "Signing in"). Defaults to `label`. */
  loadingLabel?: string;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  /** `link` for navigation actions. */
  role?: 'button' | 'link';
  fullWidth?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

export type VariantColors = { bg: string; bgPressed: string; fg: string; icon: string; border: string };

export function variantColors(variant: ButtonVariant, t: ColorPalette): VariantColors {
  switch (variant) {
    case 'primary':
      return { bg: t.primary, bgPressed: t.primaryContainer, fg: t.onPrimary, icon: t.onPrimary, border: t.primary };
    case 'secondary':
      // Neutral text with a primary icon ("Import Google XLS").
      return {
        bg: t.surfaceContainerLowest,
        bgPressed: t.surfaceContainerLow,
        fg: t.onSurface,
        icon: t.primary,
        border: t.outlineVariant,
      };
    case 'outline':
      // Primary text and icon ("Export Print Batch", "Full Pass View").
      return {
        bg: t.surfaceContainerLowest,
        bgPressed: t.surfaceContainerHigh,
        fg: t.primary,
        icon: t.primary,
        border: t.outlineVariant,
      };
    case 'tonal':
      return {
        bg: t.secondaryContainer,
        bgPressed: t.secondaryContainer,
        fg: t.onSecondaryContainer,
        icon: t.onSecondaryContainer,
        border: t.secondaryContainer,
      };
    case 'text':
      return {
        bg: 'transparent',
        bgPressed: t.surfaceContainerHigh,
        fg: t.onSurfaceVariant,
        icon: t.onSurfaceVariant,
        border: 'transparent',
      };
    case 'warning':
      // "Flag for Renewal".
      return { bg: t.warning, bgPressed: t.onWarningContainer, fg: t.onWarning, icon: t.onWarning, border: t.warning };
    case 'danger':
      // "Report Unregistered ID".
      return { bg: t.error, bgPressed: t.onErrorContainer, fg: t.onError, icon: t.onError, border: t.error };
    case 'header':
      // Icon buttons on the navy app header (same colours in both themes).
      return { bg: t.headerContainer, bgPressed: t.header, fg: t.onHeader, icon: t.onHeader, border: t.headerContainer };
    case 'danger-outline':
      // "Sign out".
      return {
        bg: t.surfaceContainerLowest,
        bgPressed: t.errorContainer,
        fg: t.error,
        icon: t.error,
        border: t.error,
      };
  }
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  loading = false,
  loadingLabel,
  disabled = false,
  accessibilityLabel,
  accessibilityHint,
  role = 'button',
  fullWidth,
  testID,
  style,
}: ButtonProps) {
  const theme = useTheme();
  const c = variantColors(variant, theme);
  const inactive = disabled || loading;
  const small = size === 'sm';
  const text = small ? Typography.labelMd : Typography.labelLg;
  return (
    <Pressable
      testID={testID}
      accessibilityRole={role}
      accessibilityLabel={loading ? (loadingLabel ?? label) : (accessibilityLabel ?? label)}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      // Small buttons keep a 44 px touch target.
      hitSlop={small ? 6 : undefined}
      style={({ pressed }) => [
        styles.base,
        small && styles.sm,
        fullWidth && styles.fullWidth,
        { backgroundColor: pressed ? c.bgPressed : c.bg, borderColor: c.border },
        disabled && !loading && styles.disabled,
        style,
      ]}>
      {loading ? (
        <ActivityIndicator size="small" color={c.fg} />
      ) : icon ? (
        <Icon name={icon} size={small ? 16 : 20} color={c.icon} />
      ) : null}
      <Text style={[text, styles.label, { color: c.fg }]} numberOfLines={1}>
        {loading && loadingLabel ? loadingLabel : label}
      </Text>
    </Pressable>
  );
}
