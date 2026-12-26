import { useEffect } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';

import { logger } from '@/lib/logger';

import {
  checkPhotoAccess,
  openPhotoSettings,
  type PhotoAccess,
  requestPhotoAccess,
} from './photoPermission';

interface PhotoAccessState {
  /** null until the first check resolves. */
  access: PhotoAccess | null;
  /**
   * Bumped on every completed check/request. With partial access the status
   * stays 'limited' while the *set* of shared photos changes (Android 14
   * re-select sheet), so consumers that must re-read photos watch this.
   */
  epoch: number;
  refresh: () => Promise<PhotoAccess>;
  request: () => Promise<PhotoAccess>;
  openSettings: () => void;
}

/**
 * Android's check() can't tell "denied" from "blocked" (don't ask again):
 * only request() reports blocked. Keep a known 'blocked' until access is
 * actually granted, or the UI would offer a button that silently does nothing.
 */
function mergeChecked(
  previous: PhotoAccess | null,
  checked: PhotoAccess,
): PhotoAccess {
  return previous === 'blocked' && checked === 'denied' ? 'blocked' : checked;
}

// Requests in flight. The system dialog pauses/resumes the app, which fires a
// foreground refresh; that stale check must not overwrite the request's result.
let requestsInFlight = 0;

/**
 * Single source of truth for photo permission, shared by every screen.
 * Not persisted: the OS is the source of truth and can change it any time.
 */
export const usePhotoAccessStore = create<PhotoAccessState>()((set, get) => ({
  access: null,
  epoch: 0,
  refresh: async () => {
    try {
      const checked = await checkPhotoAccess();
      if (requestsInFlight > 0) {
        return get().access ?? checked;
      }
      const access = mergeChecked(get().access, checked);
      set(state => ({ access, epoch: state.epoch + 1 }));
      return access;
    } catch (error) {
      // A failed check is not a revocation: keep the last known status.
      logger.warn('Photo permission check failed', { error });
      const previous = get().access;
      if (previous === null) {
        set({ access: 'denied' });
      }
      return previous ?? 'denied';
    }
  },
  request: async () => {
    requestsInFlight++;
    try {
      const access = await requestPhotoAccess();
      set(state => ({ access, epoch: state.epoch + 1 }));
      return access;
    } catch (error) {
      logger.warn('Photo permission request failed', { error });
      return get().access ?? 'denied';
    } finally {
      requestsInFlight--;
    }
  },
  openSettings: () => {
    openPhotoSettings().catch((error: unknown) =>
      logger.warn('Could not open app settings', { error }),
    );
  },
}));

// The user can change access in system Settings while we're backgrounded
// (or via Android 14's re-select sheet); re-check whenever we come back.
let appStateSubscribed = false;
function subscribeToForeground() {
  if (appStateSubscribed) {
    return;
  }
  appStateSubscribed = true;
  AppState.addEventListener('change', state => {
    if (state === 'active') {
      usePhotoAccessStore.getState().refresh();
    }
  });
}

/** Current photo access (checked on first use, refreshed on app foreground). */
export function usePhotoAccess() {
  const access = usePhotoAccessStore(s => s.access);
  const request = usePhotoAccessStore(s => s.request);
  const openSettings = usePhotoAccessStore(s => s.openSettings);

  useEffect(() => {
    subscribeToForeground();
    if (usePhotoAccessStore.getState().access === null) {
      usePhotoAccessStore.getState().refresh();
    }
  }, []);

  return { access, request, openSettings };
}

/** True when photos can be read (fully or the user's selection). */
export function canReadPhotos(access: PhotoAccess | null): boolean {
  return access === 'granted' || access === 'limited';
}
