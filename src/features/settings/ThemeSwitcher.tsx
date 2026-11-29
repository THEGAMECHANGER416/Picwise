import React from 'react';

import { SegmentedControl, type SegmentedOption } from '@/components';
import {
  type ThemePreference,
  useSettingsStore,
} from '@/store/useSettingsStore';

const OPTIONS: readonly SegmentedOption<ThemePreference>[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

/**
 * Owns its store subscription so changing the theme re-renders only this
 * control; the rest of the screen is repainted natively by Unistyles.
 */
export function ThemeSwitcher() {
  const value = useSettingsStore(s => s.themePreference);
  const setThemePreference = useSettingsStore(s => s.setThemePreference);

  return (
    <SegmentedControl
      options={OPTIONS}
      value={value}
      onChange={setThemePreference}
      accessibilityLabel="Appearance"
    />
  );
}
