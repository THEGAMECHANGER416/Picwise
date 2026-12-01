import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { zustandStorage } from '@/lib/storage';

export const THEME_PREFERENCES = ['system', 'light', 'dark'] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];

/**
 * Where the AI model runs. 'gpu' tries OpenCL first and falls back to the CPU
 * on its own; 'cpu' never touches the GPU. Only switchable in debug builds.
 */
export const CLASSIFIER_BACKENDS = ['gpu', 'cpu'] as const;
export type ClassifierBackend = (typeof CLASSIFIER_BACKENDS)[number];

type PersistedSettings = Pick<
  SettingsState,
  'themePreference' | 'hasCompletedOnboarding' | 'classifierBackend'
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
  if (
    CLASSIFIER_BACKENDS.includes(value.classifierBackend as ClassifierBackend)
  ) {
    out.classifierBackend = value.classifierBackend as ClassifierBackend;
  }
  return out;
}

interface SettingsState {
  themePreference: ThemePreference;
  hasCompletedOnboarding: boolean;
  classifierBackend: ClassifierBackend;
  setThemePreference: (preference: ThemePreference) => void;
  /** Dev tooling: compare CPU and GPU speed. */
  setClassifierBackend: (backend: ClassifierBackend) => void;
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
      classifierBackend: 'gpu',
      setThemePreference: themePreference => set({ themePreference }),
      setClassifierBackend: classifierBackend => set({ classifierBackend }),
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
        classifierBackend,
      }): PersistedSettings => ({
        themePreference,
        hasCompletedOnboarding,
        classifierBackend,
      }),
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
