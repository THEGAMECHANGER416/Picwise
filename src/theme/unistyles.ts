import { Appearance } from 'react-native';
import { StyleSheet, UnistylesRuntime } from 'react-native-unistyles';

import {
  type ThemePreference,
  useSettingsStore,
} from '@/store/useSettingsStore';

import { themes } from './themes';
import { breakpoints } from './tokens';

type AppThemes = typeof themes;
type AppBreakpoints = typeof breakpoints;

declare module 'react-native-unistyles' {
  export interface UnistylesThemes extends AppThemes {}
  export interface UnistylesBreakpoints extends AppBreakpoints {}
}

function settingsFor(preference: ThemePreference) {
  return preference === 'system'
    ? ({ adaptiveThemes: true } as const)
    : ({ initialTheme: preference } as const);
}

/**
 * Mirrors the preference into the native night mode (AppCompatDelegate) so
 * system UI we don't draw (alerts, permission dialogs, keyboard, window
 * background) matches the in-app theme. `uiMode` is in the activity's
 * configChanges, so this does not recreate the activity.
 */
function syncNativeColorScheme(preference: ThemePreference): void {
  Appearance.setColorScheme(
    preference === 'system' ? 'unspecified' : preference,
  );
}

/** Applies a preference at runtime; Unistyles repaints natively without React re-renders. */
export function applyThemePreference(preference: ThemePreference): void {
  syncNativeColorScheme(preference);
  if (preference === 'system') {
    UnistylesRuntime.setAdaptiveThemes(true);
    return;
  }
  UnistylesRuntime.setAdaptiveThemes(false);
  UnistylesRuntime.setTheme(preference);
}

const initialPreference = useSettingsStore.getState().themePreference;

// Must run before any `StyleSheet.create` is evaluated: imported first in index.js.
StyleSheet.configure({
  themes,
  breakpoints,
  settings: settingsFor(initialPreference),
});
syncNativeColorScheme(initialPreference);

useSettingsStore.subscribe((state, prev) => {
  if (state.themePreference !== prev.themePreference) {
    applyThemePreference(state.themePreference);
  }
});
