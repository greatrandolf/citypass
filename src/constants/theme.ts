/**
 * CityPass Verifier design tokens (the same tokens as the CityPass portal).
 *
 * Colors are the Material 3 roles from `ui-ux/vendor-management/scanner.html`, renamed to camelCase.
 * This is the only file in the app that may contain color literals.
 */

import '@/global.css';

import { Platform, type TextStyle } from 'react-native';

const light = {
  primary: '#00274A',
  onPrimary: '#FFFFFF',
  primaryContainer: '#0B3D6B',
  onPrimaryContainer: '#D3E4FF',
  secondary: '#845400',
  onSecondary: '#FFFFFF',
  secondaryContainer: '#FEB64F',
  onSecondaryContainer: '#462B00',
  tertiary: '#3F1D00',
  onTertiary: '#FFFFFF',
  tertiaryContainer: '#5F2F00',
  onTertiaryContainer: '#FFDCC4',
  error: '#BA1A1A',
  onError: '#FFFFFF',
  errorContainer: '#FFDAD6',
  onErrorContainer: '#93000A',
  background: '#F9F9FD',
  onBackground: '#1A1C1F',
  surface: '#F9F9FD',
  surfaceDim: '#DADADE',
  surfaceBright: '#FFFFFF',
  surfaceContainerLowest: '#FFFFFF',
  surfaceContainerLow: '#F3F3F8',
  surfaceContainer: '#EEEDF2',
  surfaceContainerHigh: '#E8E8EC',
  surfaceContainerHighest: '#E2E2E6',
  onSurface: '#1A1C1F',
  surfaceVariant: '#DFE2EC',
  onSurfaceVariant: '#42474F',
  outline: '#737780',
  outlineVariant: '#C3C6D0',
  inverseSurface: '#2F3034',
  inverseOnSurface: '#F1F0F5',
  inversePrimary: '#A2C9FF',
  success: '#166534',
  onSuccess: '#FFFFFF',
  successContainer: '#DCFCE7',
  onSuccessContainer: '#14532D',
  warning: '#92400E',
  onWarning: '#FFFFFF',
  warningContainer: '#FEF3C7',
  onWarningContainer: '#78350F',
  /** Scrim behind overlays (the "Checking…" layer over the viewfinder). */
  scrim: 'rgba(0, 0, 0, 0.45)',
  /** App header: always the brand navy with gold accents, in both themes. */
  header: '#00274A',
  headerContainer: '#0B3D6B',
  onHeader: '#FFFFFF',
  headerAccent: '#FEB64F',
  /** Viewfinder: dark base behind the camera, a 35% primary tint over it, a faint reticle fill. */
  viewfinderBase: '#2F3034',
  viewfinderTint: 'rgba(0, 39, 74, 0.35)',
  reticleFill: 'rgba(255, 255, 255, 0.1)',
  /** Text on the viewfinder (always over the dark camera area). */
  onViewfinder: '#FFFFFF',
} as const;

export type ColorRole = keyof typeof light;
export type ColorPalette = Record<ColorRole, string>;

const dark: ColorPalette = {
  primary: '#A2C9FF',
  onPrimary: '#00315B',
  primaryContainer: '#0B3D6B',
  onPrimaryContainer: '#D3E4FF',
  secondary: '#FFB958',
  onSecondary: '#462B00',
  secondaryContainer: '#C3841F',
  onSecondaryContainer: '#140900',
  tertiary: '#FFB781',
  onTertiary: '#4E2600',
  tertiaryContainer: '#5F2F00',
  onTertiaryContainer: '#FFDCC4',
  error: '#FFB4AB',
  onError: '#690005',
  errorContainer: '#93000A',
  onErrorContainer: '#FFDAD6',
  background: '#121317',
  onBackground: '#E2E2E6',
  surface: '#121317',
  surfaceDim: '#121317',
  surfaceBright: '#38393D',
  surfaceContainerLowest: '#0C0E11',
  surfaceContainerLow: '#1A1C1F',
  surfaceContainer: '#1E2023',
  surfaceContainerHigh: '#282A2D',
  surfaceContainerHighest: '#333538',
  onSurface: '#E2E2E6',
  surfaceVariant: '#42474F',
  onSurfaceVariant: '#C3C6D0',
  outline: '#8D919A',
  outlineVariant: '#42474F',
  inverseSurface: '#E2E2E6',
  inverseOnSurface: '#2F3034',
  inversePrimary: '#386090',
  // Derived: the reference defines only one set of status roles.
  success: '#86EFAC',
  onSuccess: '#14532D',
  successContainer: '#14532D',
  onSuccessContainer: '#DCFCE7',
  warning: '#FCD34D',
  onWarning: '#78350F',
  warningContainer: '#78350F',
  onWarningContainer: '#FEF3C7',
  scrim: 'rgba(0, 0, 0, 0.6)',
  header: '#00274A',
  headerContainer: '#0B3D6B',
  onHeader: '#FFFFFF',
  headerAccent: '#FEB64F',
  viewfinderBase: '#0C0E11',
  viewfinderTint: 'rgba(0, 39, 74, 0.35)',
  reticleFill: 'rgba(255, 255, 255, 0.1)',
  onViewfinder: '#FFFFFF',
};

export const Colors: { light: ColorPalette; dark: ColorPalette } = { light, dark };

export const Radius = {
  sm: 4,
  md: 8,
  lg: 12,
  xl: 16,
  xxl: 24,
  full: 9999,
} as const;

export const Spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  /** 12 px: the reference's `gap-3` / `px-3`. */
  smd: 12,
  md: 16,
  /** 20 px: the reference's `p-5`. */
  mdl: 20,
  lg: 24,
  xl: 32,
  section: 48,
  pageMargin: 24,
} as const;

/** Minimum touch target for interactive elements. */
export const MinTouchTarget = 44;

/**
 * Loaded font family names. Each weight is its own family because Android does not synthesize
 * weights for custom fonts, so text styles set a weight-specific `fontFamily` instead of
 * `fontWeight`. On web a CSS fallback stack is appended.
 */
export const FontFamilies = {
  displaySemiBold: 'WixMadeforDisplay_600SemiBold',
  displayBold: 'WixMadeforDisplay_700Bold',
  bodyRegular: 'RadioCanadaBig_400Regular',
  bodyMedium: 'RadioCanadaBig_500Medium',
  bodySemiBold: 'RadioCanadaBig_600SemiBold',
  bodyBold: 'RadioCanadaBig_700Bold',
  monoRegular: 'RedHatMono_400Regular',
  monoMedium: 'RedHatMono_500Medium',
  monoSemiBold: 'RedHatMono_600SemiBold',
} as const;

type FontFamilyKey = keyof typeof FontFamilies;

const WEB_FALLBACK: Record<'display' | 'body' | 'mono', string> = {
  display: 'var(--font-display)',
  body: 'var(--font-body)',
  mono: 'var(--font-mono)',
};

function family(key: FontFamilyKey): string {
  const name = FontFamilies[key];
  if (Platform.OS !== 'web') return name;
  const group = key.startsWith('display') ? 'display' : key.startsWith('mono') ? 'mono' : 'body';
  return `${name}, ${WEB_FALLBACK[group]}`;
}

export const Fonts = {
  display: family('displayBold'),
  displaySemiBold: family('displaySemiBold'),
  body: family('bodyRegular'),
  bodyMedium: family('bodyMedium'),
  bodySemiBold: family('bodySemiBold'),
  bodyBold: family('bodyBold'),
  mono: family('monoMedium'),
  monoRegular: family('monoRegular'),
  monoSemiBold: family('monoSemiBold'),
} as const;

type TypeStyle = Pick<TextStyle, 'fontFamily' | 'fontSize' | 'lineHeight' | 'letterSpacing'>;

export const Typography = {
  displayMd: { fontFamily: Fonts.display, fontSize: 36, lineHeight: 44, letterSpacing: -0.5 },
  displayMdMobile: { fontFamily: Fonts.display, fontSize: 28, lineHeight: 34, letterSpacing: -0.25 },
  headlineLg: { fontFamily: Fonts.display, fontSize: 28, lineHeight: 36, letterSpacing: -0.25 },
  headlineMd: { fontFamily: Fonts.displaySemiBold, fontSize: 22, lineHeight: 28, letterSpacing: 0 },
  titleLg: { fontFamily: Fonts.bodySemiBold, fontSize: 18, lineHeight: 24, letterSpacing: 0 },
  /** Section titles in the reference use the headline face at title size. */
  titleLgDisplay: { fontFamily: Fonts.displaySemiBold, fontSize: 18, lineHeight: 24, letterSpacing: 0 },
  titleMd: { fontFamily: Fonts.bodySemiBold, fontSize: 16, lineHeight: 22, letterSpacing: 0 },
  titleMdDisplay: { fontFamily: Fonts.displaySemiBold, fontSize: 16, lineHeight: 22, letterSpacing: 0 },
  bodyLg: { fontFamily: Fonts.body, fontSize: 16, lineHeight: 24, letterSpacing: 0 },
  bodyMd: { fontFamily: Fonts.body, fontSize: 14, lineHeight: 20, letterSpacing: 0 },
  labelLg: { fontFamily: Fonts.bodySemiBold, fontSize: 14, lineHeight: 20, letterSpacing: 0.1 },
  labelMd: { fontFamily: Fonts.bodySemiBold, fontSize: 12, lineHeight: 16, letterSpacing: 0.2, },
  labelSm: { fontFamily: Fonts.bodyMedium, fontSize: 11, lineHeight: 14, letterSpacing: 0.3 },
  monoMd: { fontFamily: Fonts.mono, fontSize: 13, lineHeight: 18, letterSpacing: 0 },
  monoSm: { fontFamily: Fonts.mono, fontSize: 11, lineHeight: 16, letterSpacing: 0.2 },
} as const satisfies Record<string, TypeStyle>;

export type TypographyVariant = keyof typeof Typography;

export const Motion = {
  stateChange: 100,
  surfaceEnter: 200,
  surfaceExit: 150,
  /** Card-read progress bar fill (card-read-progress D7). */
  progressFill: 300,
} as const;

/** Layout breakpoints live in `@packages/responsive`; re-exported here as tokens. */
export { Breakpoints } from '@packages/responsive';

/** Content column width on wide (web) screens; phones use the full width. */
export const MaxContentWidth = 480;
