import { useEffect, useRef, type ComponentRef } from 'react';
import { ActivityIndicator, Platform, Pressable, type StyleProp, type View, type ViewStyle } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

import { variantColors, type ButtonVariant } from '../Button';
import { Icon, type IconName } from '../Icon';
import { styles } from './styles';

export type IconButtonProps = {
  icon: IconName;
  /** Accessible name, also the web tooltip. Required: the button has no visible text. */
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  loading?: boolean;
  /** Accessible name while loading (e.g. "Preparing print…"). Defaults to `label`. */
  loadingLabel?: string;
  disabled?: boolean;
  accessibilityHint?: string;
  /** `link` for navigation actions. */
  role?: 'button' | 'link';
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/** Square, icon-only button with a 44 x 44 touch target and a native tooltip on web. */
export function IconButton({
  icon,
  label,
  onPress,
  variant = 'outline',
  loading = false,
  loadingLabel,
  disabled = false,
  accessibilityHint,
  role = 'button',
  testID,
  style,
}: IconButtonProps) {
  const theme = useTheme();
  const c = variantColors(variant, theme);
  const inactive = disabled || loading;
  const name = loading ? (loadingLabel ?? label) : label;
  const ref = useRef<ComponentRef<typeof View>>(null);

  // react-native-web does not forward `title`; set it on the DOM node after mount (SSR-safe).
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const node = ref.current as unknown as { setAttribute?: (k: string, v: string) => void } | null;
    node?.setAttribute?.('title', name);
  }, [name]);

  return (
    <Pressable
      ref={ref}
      testID={testID}
      accessibilityRole={role}
      accessibilityLabel={name}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: pressed ? c.bgPressed : c.bg, borderColor: c.border },
        disabled && !loading && styles.disabled,
        style,
      ]}>
      {loading ? <ActivityIndicator size="small" color={c.icon} /> : <Icon name={icon} size={20} color={c.icon} />}
    </Pressable>
  );
}
