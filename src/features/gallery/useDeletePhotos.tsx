import React, { useCallback, useRef, useState } from 'react';

import { toast } from '@/components';
import { haptics } from '@/lib/haptics';

import type { RemoveMode } from './api/mediaLibrary';
import { DeleteSheet } from './components/DeleteSheet';
import { removedMessage, removeWithConfirmation } from './removePhotosFlow';
import type { SelectablePhoto } from './selectionStore';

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
      if ((await removeWithConfirmation(photos, mode)) !== 'removed') {
        return;
      }
      const bytes = photos.reduce((sum, p) => sum + p.sizeBytes, 0);
      toast.show(removedMessage(photos.length, bytes, mode));
      onDeletedRef.current?.();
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
