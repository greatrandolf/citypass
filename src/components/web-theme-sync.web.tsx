import { useEffect } from 'react';

import { useTheme, useThemeName } from '@/hooks/use-theme';

/** Keeps CSS variables used by `global.css` (focus ring, page background) in sync with the theme. */
export function WebThemeSync() {
  const theme = useTheme();
  const name = useThemeName();
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--focus-ring', theme.primary);
    root.style.backgroundColor = theme.background;
    root.style.colorScheme = name;
  }, [theme, name]);
  return null;
}
