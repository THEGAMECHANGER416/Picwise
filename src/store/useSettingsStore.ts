import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { zustandStorage } from '@/lib/storage';

export const THEME_PREFERENCES = ['system', 'light', 'dark'] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];

type PersistedSettings = Pick<
  SettingsState,
  'themePreference' | 'hasCompletedOnboarding'
>;

/**
 * Validates whatever was on disk (old versions, manual edits, corruption):
 * a bad value must fall back to the default, never reach the theme engine.
 */
export function sanitizeSettings(raw: unknown): Partial<PersistedSettings> {
  if (raw === null || typeof raw !== 'object') {
    return {};
  }
  const value = raw as Record<string, unknown>;
  const out: Partial<PersistedSettings> = {};
  if (THEME_PREFERENCES.includes(value.themePreference as ThemePreference)) {
    out.themePreference = value.themePreference as ThemePreference;
  }
  if (typeof value.hasCompletedOnboarding === 'boolean') {
    out.hasCompletedOnboarding = value.hasCompletedOnboarding;
  }
  return out;
}

interface SettingsState {
  themePreference: ThemePreference;
  hasCompletedOnboarding: boolean;
  setThemePreference: (preference: ThemePreference) => void;
  completeOnboarding: () => void;
  /** Dev tooling: replay onboarding. */
  resetOnboarding: () => void;
}

/**
 * User preferences, persisted to MMKV. Hydration is synchronous, so values
 * are correct on the very first render.
 *
 * Read with selectors: `useSettingsStore(s => s.themePreference)`.
 */
export const useSettingsStore = create<SettingsState>()(
  persist(
    set => ({
      themePreference: 'system',
      hasCompletedOnboarding: false,
      setThemePreference: themePreference => set({ themePreference }),
      completeOnboarding: () => set({ hasCompletedOnboarding: true }),
      resetOnboarding: () => set({ hasCompletedOnboarding: false }),
    }),
    {
      name: 'settings',
      version: 1,
      storage: createJSONStorage(() => zustandStorage),
      partialize: ({
        themePreference,
        hasCompletedOnboarding,
      }): PersistedSettings => ({ themePreference, hasCompletedOnboarding }),
      // Future schema changes: transform `persisted` by `version` here.
      // Without a migrate, a version bump would silently reset onboarding.
      migrate: persisted => sanitizeSettings(persisted) as SettingsState,
      merge: (persisted, current) => ({
        ...current,
        ...sanitizeSettings(persisted),
      }),
    },
  ),
);
