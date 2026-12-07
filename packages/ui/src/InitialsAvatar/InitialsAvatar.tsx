import { Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Fonts, Radius, type ColorPalette } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { Icon } from '../Icon';
import { styles } from './styles';

export type InitialsAvatarProps = {
  name: string;
  size?: number;
  shape?: 'circle' | 'rounded';
  palette?: ColorPalette;
  style?: StyleProp<ViewStyle>;
};

/** Up to two initials: "Juan Dela Cruz" -> "JC"; "DELA CRUZ, JUAN" -> "JD" (given name, then surname). */
export function initialsOf(name: string): string {
  const comma = name.indexOf(',');
  if (comma >= 0) {
    const surname = name.slice(0, comma).trim()[0] ?? '';
    const given = name.slice(comma + 1).trim()[0] ?? '';
    return (given + surname).toUpperCase();
  }
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';
  const first = words[0][0] ?? '';
  const last = words.length > 1 ? (words[words.length - 1][0] ?? '') : '';
  return (first + last).toUpperCase();
}

/** Placeholder for a missing photo. Shows a person icon when the name is empty. */
export function InitialsAvatar({ name, size = 36, shape = 'rounded', palette, style }: InitialsAvatarProps) {
  const theme = useTheme();
  const c = palette ?? theme;
  const initials = initialsOf(name);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={name.trim() ? `${name.trim()} (no photo)` : 'No photo'}
      style={[
        styles.root,
        {
          width: size,
          height: size,
          borderRadius: shape === 'circle' ? Radius.full : Math.max(Radius.sm, size * 0.08),
          backgroundColor: c.surfaceContainer,
          borderColor: c.outlineVariant,
        },
        style,
      ]}>
      {initials ? (
        <Text style={{ fontFamily: Fonts.display, fontSize: size * 0.36, lineHeight: size * 0.44, color: c.primary }}>
          {initials}
        </Text>
      ) : (
        <Icon name="person" size={size * 0.5} color={c.onSurfaceVariant} />
      )}
    </View>
  );
}
