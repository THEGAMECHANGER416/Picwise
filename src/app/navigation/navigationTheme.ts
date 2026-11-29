import {
  DefaultTheme,
  type Theme as NavigationTheme,
} from '@react-navigation/native';

import { fonts } from '@/theme';

/**
 * Static navigation theme. Navigation surfaces are transparent so the
 * Unistyles-themed root view (and each `Screen`) paints the background.
 * Because this object never changes, a theme switch does NOT re-render the
 * navigator tree: Unistyles updates every style natively instead.
 * Headers are rendered by our own themed components, never the native header.
 */
export const navigationTheme: NavigationTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: 'transparent',
    card: 'transparent',
    border: 'transparent',
  },
  fonts: {
    regular: { fontFamily: fonts.medium, fontWeight: 'normal' },
    medium: { fontFamily: fonts.medium, fontWeight: 'normal' },
    bold: { fontFamily: fonts.bold, fontWeight: 'normal' },
    heavy: { fontFamily: fonts.extrabold, fontWeight: 'normal' },
  },
};
