import { createMMKV } from 'react-native-mmkv';
import type { StateStorage } from 'zustand/middleware';

/** The subset of MMKV the app uses (lets a memory fallback stand in). */
export interface KeyValueStorage {
  getString: (key: string) => string | undefined;
  set: (key: string, value: string) => void;
  remove: (key: string) => void;
  clearAll: () => void;
}

function memoryStorage(): KeyValueStorage {
  const values = new Map<string, string>();
  return {
    getString: key => values.get(key),
    set: (key, value) => {
      values.set(key, value);
    },
    remove: key => {
      values.delete(key);
    },
    clearAll: () => values.clear(),
  };
}

/**
 * Single app-wide MMKV instance (synchronous, JSI-backed). Synchronous reads
 * let persisted stores hydrate before the first render, so there is no flash
 * of default state (e.g. wrong theme) on launch.
 *
 * Storage is a convenience, never a reason to crash. This runs at import time
 * (before error boundaries exist), so: a corrupt file is recovered by MMKV,
 * an unusable store falls back to memory for the session, and every
 * read/write fails soft.
 */
function openStorage(): KeyValueStorage {
  try {
    return createMMKV({ id: 'picwise', recoveryStrategy: 'recover-on-error' });
  } catch (error) {
    console.warn('[storage] MMKV unavailable; settings won’t persist', error);
    return memoryStorage();
  }
}

export const storage: KeyValueStorage = openStorage();

function warn(operation: string, key: string, error: unknown) {
  // Not the app logger: it persists through this module (import cycle).
  console.warn(`[storage] ${operation} "${key}" failed`, error);
}

/** Zustand `persist` adapter (fail-soft: settings fall back to defaults). */
export const zustandStorage: StateStorage = {
  getItem: key => {
    try {
      return storage.getString(key) ?? null;
    } catch (error) {
      warn('read', key, error);
      return null;
    }
  },
  setItem: (key, value) => {
    try {
      storage.set(key, value);
    } catch (error) {
      warn('write', key, error);
    }
  },
  removeItem: key => {
    try {
      storage.remove(key);
    } catch (error) {
      warn('remove', key, error);
    }
  },
};
