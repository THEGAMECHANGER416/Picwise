/**
 * Raw palette. Never import these directly in UI code; use semantic
 * tokens from `useTheme()` so light/dark (and future themes) stay consistent.
 */
const palette = {
  white: '#FFFFFF',
  neutral50: '#F7F8FA',
  neutral100: '#EEF0F4',
  neutral300: '#C9CED8',
  neutral500: '#7A8394',
  neutral800: '#1F2430',
  neutral900: '#12151C',
  neutral950: '#0A0C10',
  brand400: '#7C8CFF',
  brand500: '#5B6CFF',
  danger400: '#FF6B6B',
  danger500: '#E5484D',
  success500: '#30A46C',
} as const;

export interface ColorTokens {
  background: string;
  surface: string;
  surfaceElevated: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  textInverse: string;
  primary: string;
  onPrimary: string;
  danger: string;
  success: string;
}

export const lightColors: ColorTokens = {
  background: palette.neutral50,
  surface: palette.white,
  surfaceElevated: palette.white,
  border: palette.neutral100,
  textPrimary: palette.neutral900,
  textSecondary: palette.neutral500,
  textInverse: palette.white,
  primary: palette.brand500,
  onPrimary: palette.white,
  danger: palette.danger500,
  success: palette.success500,
};

export const darkColors: ColorTokens = {
  background: palette.neutral950,
  surface: palette.neutral900,
  surfaceElevated: palette.neutral800,
  border: palette.neutral800,
  textPrimary: palette.neutral50,
  textSecondary: palette.neutral300,
  textInverse: palette.neutral950,
  primary: palette.brand400,
  onPrimary: palette.neutral950,
  danger: palette.danger400,
  success: palette.success500,
};
