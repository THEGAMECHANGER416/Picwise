import { useColorScheme } from 'react-native';

import { type ColorTokens, darkColors, lightColors } from './colors';
import { radii, spacing } from './spacing';
import { typography } from './typography';

export interface Theme {
  dark: boolean;
  colors: ColorTokens;
  spacing: typeof spacing;
  radii: typeof radii;
  typography: typeof typography;
}

// Built once at module load: `useTheme` returns a stable reference per scheme,
// so consumers can safely use it in memo/effect dependency arrays.
export const lightTheme: Theme = {
  dark: false,
  colors: lightColors,
  spacing,
  radii,
  typography,
};

export const darkTheme: Theme = {
  ...lightTheme,
  dark: true,
  colors: darkColors,
};

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? darkTheme : lightTheme;
}

export type { ColorTokens } from './colors';
export type { Spacing } from './spacing';
export { radii, spacing } from './spacing';
export type { TypographyVariant } from './typography';
export { typography } from './typography';
