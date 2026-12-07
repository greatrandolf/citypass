import { SymbolView } from 'expo-symbols';
import type { StyleProp, ViewStyle } from 'react-native';

import { ICONS, type IconName } from './icons';
import { styles } from './styles';

export type IconProps = {
  name: IconName;
  size?: number;
  /** Any resolved theme color. */
  color: string;
  style?: StyleProp<ViewStyle>;
};

/** Decorative icon. Hidden from assistive tech; the surrounding control carries the label. */
export function Icon({ name, size = 20, color, style }: IconProps) {
  const icon = ICONS[name];
  return (
    <SymbolView
      name={{ ios: icon.ios, android: icon.material, web: icon.material }}
      size={size}
      tintColor={color}
      style={[styles.icon, { width: size, height: size }, style]}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    />
  );
}
