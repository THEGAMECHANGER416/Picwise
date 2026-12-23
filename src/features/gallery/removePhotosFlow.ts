import { toast } from '@/components';
import { forgetPhotos } from '@/features/scan/forgetPhotos';
import { toAppError } from '@/lib/errors';
import { formatBytes, formatCount } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { logger } from '@/lib/logger';

import { type RemoveMode, removePhotos } from './api/mediaLibrary';
import { useGalleryStore } from './galleryStore';

export type RemoveOutcome = 'removed' | 'cancelled' | 'failed';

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
 */
export async function removeWithConfirmation(
  photos: readonly { id: string; sizeBytes: number }[],
  mode: RemoveMode,
): Promise<RemoveOutcome> {
  if (inFlight || photos.length === 0) {
    return 'cancelled';
  }
  inFlight = true;
  const ids = photos.map(p => p.id);
  try {
    const confirmed = await removePhotos(ids, mode);
    if (!confirmed) {
      return 'cancelled'; // Cancelled in Android's dialog: nothing changed.
    }
    useGalleryStore.getState().removeLocally(new Set(ids));
    // Gone for good: no deck card, mark or scan result may outlive them.
    forgetPhotos(new Set(ids));
    haptics.success();
    return 'removed';
  } catch (error) {
    const appError = toAppError(error, 'DELETE_FAILED');
    if (appError.code === 'BUSY') {
      return 'cancelled'; // The system dialog is already up; it will answer.
    }
    logger.error('Delete failed', { error: appError, mode, count: ids.length });
    toast.show(appError.userMessage, 'error');
    return 'failed';
  } finally {
    inFlight = false;
  }
}
