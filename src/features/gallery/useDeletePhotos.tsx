import React, { useCallback, useRef, useState } from 'react';

import { toast } from '@/components';
import { toAppError } from '@/lib/errors';
import { formatBytes, formatCount } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { logger } from '@/lib/logger';

import { type RemoveMode, removePhotos } from './api/mediaLibrary';
import { DeleteSheet } from './components/DeleteSheet';
import { useGalleryStore } from './galleryStore';
import type { SelectablePhoto } from './selectionStore';

function resultMessage(count: number, bytes: number, mode: RemoveMode) {
  const what = count === 1 ? '1 photo' : `${formatCount(count)} photos`;
  return mode === 'trash'
    ? `${what} moved to trash`
    : `${what} deleted · ${formatBytes(bytes)} freed`;
}

/**
 * The whole delete flow, shared by the grid and the viewer:
 * Picwise sheet (trash vs permanent) → Android system confirmation →
 * optimistic removal + toast. Render `sheet` once; call `requestDelete`.
 */
export function useDeletePhotos(options?: {
  /** After a confirmed delete (e.g. to leave selection mode). */
  onDeleted?: () => void;
}) {
  const [pending, setPending] = useState<readonly SelectablePhoto[] | null>(
    null,
  );
  const onDeletedRef = useRef(options?.onDeleted);
  onDeletedRef.current = options?.onDeleted;
  // One request at a time: a double tap on "Delete" must not start two.
  const inFlight = useRef(false);

  const requestDelete = useCallback((photos: readonly SelectablePhoto[]) => {
    if (photos.length > 0) {
      haptics.warning();
      setPending(photos);
    }
  }, []);

  const cancel = useCallback(() => setPending(null), []);

  const confirm = useCallback(
    async (mode: RemoveMode) => {
      const photos = pending ?? [];
      setPending(null);
      if (inFlight.current || photos.length === 0) {
        return;
      }
      inFlight.current = true;
      const ids = photos.map(p => p.id);
      try {
        const confirmed = await removePhotos(ids, mode);
        if (!confirmed) {
          return; // Cancelled in Android's dialog: nothing changed.
        }
        const removed = new Set(ids);
        useGalleryStore.getState().removeLocally(removed);
        haptics.success();
        const bytes = photos.reduce((sum, p) => sum + p.sizeBytes, 0);
        toast.show(resultMessage(ids.length, bytes, mode));
        onDeletedRef.current?.();
      } catch (error) {
        const appError = toAppError(error, 'DELETE_FAILED');
        if (appError.code === 'BUSY') {
          return; // The system dialog is already up; it will answer.
        }
        logger.error('Delete failed', {
          error: appError,
          mode,
          count: ids.length,
        });
        toast.show(appError.userMessage, 'error');
      } finally {
        inFlight.current = false;
      }
    },
    [pending],
  );

  // Keep showing the last request while the sheet animates out (otherwise the
  // title would flash "Delete 0 photos?" during the exit).
  const shown = useRef<readonly SelectablePhoto[]>([]);
  if (pending) {
    shown.current = pending;
  }
  const totalBytes = shown.current.reduce((sum, p) => sum + p.sizeBytes, 0);

  const sheet = (
    <DeleteSheet
      visible={pending !== null}
      count={shown.current.length}
      totalBytes={totalBytes}
      onConfirm={confirm}
      onCancel={cancel}
    />
  );

  return { requestDelete, sheet };
}
