import type { ColorPalette } from '@/constants/theme';
import type { StatusTone } from '@/utils/scan-status';

export type ToneColors = { container: string; onContainer: string; accent: string };

/** Container, text-on-container and accent (icon, border, dates) colours for a status tone. */
export function toneColors(tone: StatusTone, t: ColorPalette): ToneColors {
  switch (tone) {
    case 'success':
      return { container: t.successContainer, onContainer: t.onSuccessContainer, accent: t.success };
    case 'warning':
      return { container: t.warningContainer, onContainer: t.onWarningContainer, accent: t.warning };
    case 'error':
      return { container: t.errorContainer, onContainer: t.onErrorContainer, accent: t.error };
  }
}
