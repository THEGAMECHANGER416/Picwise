import { createMMKV } from 'react-native-mmkv';
import type { StateStorage } from 'zustand/middleware';

/**
 * Single app-wide MMKV instance (synchronous, JSI-backed). Synchronous reads
 * let persisted stores hydrate before the first render, so there is no flash
 * of default state (e.g. wrong theme) on launch.
 */
export const storage = createMMKV({ id: 'picwise' });

/** Zustand `persist` adapter. */
export const zustandStorage: StateStorage = {
  getItem: key => storage.getString(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
  removeItem: key => {
    storage.remove(key);
  },
};
