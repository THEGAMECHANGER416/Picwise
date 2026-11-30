import { palette as p } from './palette';
import { hitTarget, motion, radii, spacing } from './tokens';
import { typography } from './typography';

export interface ColorTokens {
  /** Screen background. */
  background: string;
  /** Cards, sheets, list rows. */
  surface: string;
  /** Grouped-section / input backgrounds, secondary buttons. */
  surfaceMuted: string;
  border: string;
  borderStrong: string;
  textPrimary: string;
  textSecondary: string;
  textTertiary: string;
  textInverse: string;
  /** Fill colour for primary actions. */
  primary: string;
  primaryPressed: string;
  /** Tinted background for brand-flavoured surfaces (chips, banners). */
  primaryMuted: string;
  /** Content on `primary`. Near-black: white on coral is only 2.8:1 (fails WCAG AA). */
  onPrimary: string;
  /** Coral as *text/icon* on the background (AA-contrast safe). */
  primaryText: string;
  accent: string;
  success: string;
  successMuted: string;
  warning: string;
  warningMuted: string;
  /** Destructive fill (buttons). */
  danger: string;
  dangerMuted: string;
  /** Destructive text/icon on the background. */
  dangerText: string;
  /** Status icons on inverted surfaces (toasts), ≥3:1 in both themes. */
  successOnInverse: string;
  dangerOnInverse: string;
  onDanger: string;
  overlay: string;
  skeleton: string;
  /** Photo viewer backdrop: always black so photos look their best, in either theme. */
  media: string;
  /** Content (icons/text) placed directly on media. */
  onMedia: string;
  /** Translucent control background for buttons floating over media. */
  mediaControl: string;
}

export interface AppTheme {
  dark: boolean;
  colors: ColorTokens;
  spacing: typeof spacing;
  radii: typeof radii;
  typography: typeof typography;
  motion: typeof motion;
  hitTarget: number;
  shadows: { card: string; raised: string };
}

const shared = { spacing, radii, typography, motion, hitTarget } as const;

export const lightTheme: AppTheme = {
  ...shared,
  dark: false,
  colors: {
    background: p.gray0,
    surface: p.gray0,
    surfaceMuted: p.gray50,
    border: p.gray100,
    borderStrong: p.gray200,
    textPrimary: p.gray950,
    textSecondary: p.gray600,
    // gray600: ≥4.5:1 on every light surface (gray500 was ~4.2:1).
    textTertiary: p.gray600,
    textInverse: p.white,
    primary: p.coral500,
    primaryPressed: p.coral600,
    primaryMuted: p.coral50,
    onPrimary: p.gray950,
    primaryText: p.coral700,
    accent: p.amber500,
    success: p.green600,
    successMuted: p.green50,
    warning: p.amber600,
    warningMuted: p.amber50,
    danger: p.red600,
    dangerMuted: p.red50,
    dangerText: p.red600,
    successOnInverse: p.green400,
    dangerOnInverse: p.red400,
    onDanger: p.white,
    overlay: 'rgba(11, 11, 12, 0.5)',
    skeleton: p.gray100,
    media: p.black,
    onMedia: p.white,
    mediaControl: 'rgba(0, 0, 0, 0.45)',
  },
  shadows: {
    // Barely-there lift; the hairline border does most of the work.
    card: '0px 1px 2px rgba(11, 11, 12, 0.04)',
    raised: '0px 8px 24px rgba(11, 11, 12, 0.10)',
  },
};

export const darkTheme: AppTheme = {
  ...shared,
  dark: true,
  colors: {
    background: p.gray950,
    surface: p.gray900,
    surfaceMuted: p.gray850,
    border: p.gray800,
    borderStrong: p.gray700,
    textPrimary: '#F4F4F5',
    textSecondary: p.gray400,
    // gray400: ≥4.5:1 on every dark surface (gray500 was ~4.3:1).
    textTertiary: p.gray400,
    textInverse: p.gray950,
    primary: p.coral500,
    primaryPressed: p.coral400,
    primaryMuted: 'rgba(255, 107, 74, 0.14)',
    onPrimary: p.gray950,
    primaryText: p.coral400,
    accent: p.amber400,
    success: p.green400,
    successMuted: 'rgba(43, 182, 115, 0.14)',
    warning: p.amber400,
    warningMuted: 'rgba(255, 179, 71, 0.12)',
    danger: p.red600,
    dangerMuted: 'rgba(240, 68, 56, 0.14)',
    dangerText: p.red400,
    successOnInverse: p.green600,
    dangerOnInverse: p.red600,
    onDanger: p.white,
    overlay: 'rgba(0, 0, 0, 0.6)',
    skeleton: p.gray850,
    media: p.black,
    onMedia: p.white,
    mediaControl: 'rgba(0, 0, 0, 0.45)',
  },
  shadows: {
    card: '0px 0px 0px rgba(0, 0, 0, 0)',
    raised: '0px 8px 24px rgba(0, 0, 0, 0.5)',
  },
};

export const themes = { light: lightTheme, dark: darkTheme } as const;
export type ThemeName = keyof typeof themes;
