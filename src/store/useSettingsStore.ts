import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { zustandStorage } from '@/lib/storage';

export type ThemePreference = 'system' | 'light' | 'dark';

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
      partialize: ({ themePreference, hasCompletedOnboarding }) => ({
        themePreference,
        hasCompletedOnboarding,
      }),
    },
  ),
);
