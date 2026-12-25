import { toast } from '@/components';
import { forgetPhotos } from '@/features/scan/forgetPhotos';
import { toAppError } from '@/lib/errors';
import { formatBytes, formatCount } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { logger } from '@/lib/logger';

import { MAX_REMOVE, type RemoveMode, removePhotos } from './api/mediaLibrary';
import { useGalleryStore } from './galleryStore';

/** A photo to remove. */
type Removable = { id: string; sizeBytes: number };

export interface RemoveResult {
  /** 'removed' as soon as any photo is gone. */
  outcome: 'removed' | 'cancelled' | 'failed';
  /** What is gone: all, or the part confirmed before a cancel or failure. */
  count: number;
  bytes: number;
}

/** "12 photos moved to trash" / "12 photos deleted · 48 MB freed". */
export function removedMessage(
  count: number,
  bytes: number,
  mode: RemoveMode,
): string {
  const what = count === 1 ? '1 photo' : `${formatCount(count)} photos`;
  return mode === 'trash'
    ? `${what} moved to trash`
    : `${what} deleted · ${formatBytes(bytes)} freed`;
}

// One request at a time, app-wide: a double tap on "Delete" (or the grid and
// Review racing) must not start two system dialogs.
let inFlight = false;

/**
 * Android's system confirmation → optimistic removal from the gallery list.
 * Shared by the grid, the viewer and Review. Failures are logged and shown
 * as a toast here; a cancel (or a dialog that is already up) changes nothing.
 *
 * One dialog, or one per MAX_REMOVE photos. Each part is recorded as soon as
 * it is confirmed; a cancel or failure stops the rest.
 */
export async function removeWithConfirmation(
  photos: readonly Removable[],
  mode: RemoveMode,
): Promise<RemoveResult> {
  const removed = { count: 0, bytes: 0 };
  /** Stopped early: what was removed until then still counts. */
  const stopped = (outcome: 'cancelled' | 'failed'): RemoveResult => ({
    outcome: removed.count > 0 ? 'removed' : outcome,
    ...removed,
  });
  if (inFlight || photos.length === 0) {
    return stopped('cancelled');
  }
  inFlight = true;
  try {
    for (let start = 0; start < photos.length; start += MAX_REMOVE) {
      const part = photos.slice(start, start + MAX_REMOVE);
      const ids = part.map(p => p.id);
      if (!(await removePhotos(ids, mode))) {
        return stopped('cancelled'); // In Android's dialog.
      }
      useGalleryStore.getState().removeLocally(new Set(ids));
      // Gone for good: no deck card, mark or scan result may outlive them.
      forgetPhotos(new Set(ids));
      removed.count += part.length;
      removed.bytes += part.reduce((sum, p) => sum + p.sizeBytes, 0);
    }
    haptics.success();
    return { outcome: 'removed', ...removed };
  } catch (error) {
    const appError = toAppError(error, 'DELETE_FAILED');
    if (appError.code === 'BUSY') {
      return stopped('cancelled'); // The dialog already up will answer.
    }
    logger.error('Delete failed', {
      error: appError,
      mode,
      count: photos.length,
      removed: removed.count,
    });
    toast.show(appError.userMessage, 'error');
    return stopped('failed');
  } finally {
    inFlight = false;
  }
}
