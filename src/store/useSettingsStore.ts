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

/**
 * How large an image the AI model reads (IMAGE_SIZES in the classifier).
 * Smaller is much faster but shows less detail. Only switchable in debug builds.
 */
export const CLASSIFIER_IMAGE_SIZES = ['small', 'medium', 'large'] as const;
export type ClassifierImageSize = (typeof CLASSIFIER_IMAGE_SIZES)[number];

type PersistedSettings = Pick<
  SettingsState,
  | 'themePreference'
  | 'hasCompletedOnboarding'
  | 'classifierBackend'
  | 'classifierImageSize'
  | 'scanInBackground'
  | 'pauseOnLowBattery'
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
  if (
    CLASSIFIER_IMAGE_SIZES.includes(
      value.classifierImageSize as ClassifierImageSize,
    )
  ) {
    out.classifierImageSize = value.classifierImageSize as ClassifierImageSize;
  }
  if (typeof value.scanInBackground === 'boolean') {
    out.scanInBackground = value.scanInBackground;
  }
  if (typeof value.pauseOnLowBattery === 'boolean') {
    out.pauseOnLowBattery = value.pauseOnLowBattery;
  }
  return out;
}

interface SettingsState {
  themePreference: ThemePreference;
  hasCompletedOnboarding: boolean;
  classifierBackend: ClassifierBackend;
  classifierImageSize: ClassifierImageSize;
  /** Keep scanning while the app is minimized (foreground service). */
  scanInBackground: boolean;
  /** Pause the scan while unplugged with power saving on or a low battery. */
  pauseOnLowBattery: boolean;
  setThemePreference: (preference: ThemePreference) => void;
  /** Dev tooling: compare CPU and GPU speed. */
  setClassifierBackend: (backend: ClassifierBackend) => void;
  /** Dev tooling: compare speed and accuracy per image size. */
  setClassifierImageSize: (size: ClassifierImageSize) => void;
  setScanInBackground: (enabled: boolean) => void;
  setPauseOnLowBattery: (enabled: boolean) => void;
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
      // The GPU stalls the whole phone's display while it runs the model.
      classifierBackend: 'cpu',
      classifierImageSize: 'small',
      scanInBackground: true,
      pauseOnLowBattery: true,
      setThemePreference: themePreference => set({ themePreference }),
      setClassifierBackend: classifierBackend => set({ classifierBackend }),
      setClassifierImageSize: classifierImageSize =>
        set({ classifierImageSize }),
      setScanInBackground: scanInBackground => set({ scanInBackground }),
      setPauseOnLowBattery: pauseOnLowBattery => set({ pauseOnLowBattery }),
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
        classifierImageSize,
        scanInBackground,
        pauseOnLowBattery,
      }): PersistedSettings => ({
        themePreference,
        hasCompletedOnboarding,
        classifierBackend,
        classifierImageSize,
        scanInBackground,
        pauseOnLowBattery,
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
