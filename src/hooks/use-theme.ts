/**
 * Light and dark palettes: https://docs.expo.dev/guides/color-schemes/
 */

import { Colors, type ColorPalette } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

export type ThemeName = 'light' | 'dark';

export function useThemeName(): ThemeName {
  return useColorScheme();
}

export function useTheme(): ColorPalette {
  return Colors[useThemeName()];
}
