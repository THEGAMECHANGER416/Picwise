import {
  DarkTheme,
  DefaultTheme,
  type Theme as NavigationTheme,
} from '@react-navigation/native';

import { darkTheme, lightTheme, type Theme } from '@/theme';

function toNavigationTheme(theme: Theme): NavigationTheme {
  const base = theme.dark ? DarkTheme : DefaultTheme;
  return {
    ...base,
    dark: theme.dark,
    colors: {
      ...base.colors,
      primary: theme.colors.primary,
      background: theme.colors.background,
      card: theme.colors.surface,
      text: theme.colors.textPrimary,
      border: theme.colors.border,
      notification: theme.colors.danger,
    },
  };
}

// Precomputed so NavigationContainer receives a stable object per scheme.
export const lightNavigationTheme = toNavigationTheme(lightTheme);
export const darkNavigationTheme = toNavigationTheme(darkTheme);
