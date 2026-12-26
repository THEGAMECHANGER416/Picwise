import { useEffect, useRef } from 'react';

import type { PhotoAccess } from '@/features/permissions/photoPermission';
import {
  canReadPhotos,
  usePhotoAccessStore,
} from '@/features/permissions/usePhotoAccess';

import { subscribeToLibraryChanges } from './api/mediaLibrary';
import { useGalleryStore } from './galleryStore';
import { useSelectionStore } from './selectionStore';

/**
 * Keeps the gallery store in sync with MediaStore while mounted:
 * - loads when photos become readable; forgets them when access is lost;
 * - re-reads when the *scope* changes: 'limited' ↔ 'granted', or a new
 *   Android 14 "Select photos" choice (same status, different photos);
 * - silently reloads on library changes (new photo, deletion elsewhere),
 *   deferred while a drag-select is in progress so tiles can't shift under
 *   the finger.
 */
export function useGallerySync(access: PhotoAccess | null): void {
  const enabled = canReadPhotos(access);
  const epoch = usePhotoAccessStore(s => s.epoch);

  // Initial load + change subscription for as long as photos are readable.
  useEffect(() => {
    const store = useGalleryStore.getState();
    if (!enabled) {
      store.reset();
      return;
    }

    let deferred = false;
    let unsubscribeDrag: (() => void) | null = null;
    const reloadWhenIdle = () => {
      if (!useSelectionStore.getState().dragging) {
        store.load('silent');
        return;
      }
      if (deferred) {
        return;
      }
      deferred = true;
      unsubscribeDrag = useSelectionStore.subscribe(state => {
        if (!state.dragging) {
          deferred = false;
          unsubscribeDrag?.();
          unsubscribeDrag = null;
          store.load('silent');
        }
      });
    };

    store.load('initial');
    const unsubscribe = subscribeToLibraryChanges(reloadWhenIdle);
    return () => {
      unsubscribe();
      unsubscribeDrag?.();
      store.cancelPending();
    };
  }, [enabled]);

  // Scope changes while readable: reconcile in place (no skeleton flash).
  const seen = useRef({ access, epoch });
  useEffect(() => {
    const previous = seen.current;
    seen.current = { access, epoch };
    const scopeChanged =
      previous.access !== access ||
      (access === 'limited' && previous.epoch !== epoch);
    if (enabled && canReadPhotos(previous.access) && scopeChanged) {
      useGalleryStore.getState().load('silent');
    }
  }, [enabled, access, epoch]);

  // An empty library can also mean access was revoked behind our back
  // (MediaStore returns no rows instead of failing): re-check once per load.
  const status = useGalleryStore(s => s.status);
  const isEmpty = useGalleryStore(s => s.photos.length === 0);
  useEffect(() => {
    if (enabled && status === 'ready' && isEmpty) {
      usePhotoAccessStore.getState().refresh();
    }
  }, [enabled, status, isEmpty]);
}
