import { create } from 'zustand';

/**
 * Global, app-wide UI state only. Feature-specific state (e.g. the photo
 * review queue) should live in its own store under `src/features/<feature>/`.
 *
 * Always read with a selector to avoid unnecessary re-renders:
 *   const done = useAppStore(s => s.hasCompletedOnboarding);
 */
interface AppState {
  hasCompletedOnboarding: boolean;
  completeOnboarding: () => void;
}

export const useAppStore = create<AppState>()(set => ({
  hasCompletedOnboarding: false,
  completeOnboarding: () => set({ hasCompletedOnboarding: true }),
}));
