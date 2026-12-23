import { readHints } from '@/features/classifier/photoContext';
import type { Photo } from '@/features/gallery/api/mediaLibrary';

import type { MonthKey } from './months';

/**
 * Scan order, as pure functions (unit-tested):
 * - months newest first, with the month the user is looking at first;
 * - inside a month, likely clutter first (screenshots, then photos from
 *   messaging apps or downloads), so the deck fills fast; then newest first.
 */

/** Newest first, `focus` moved to the front when it is one of them. */
export function orderMonths(
  months: readonly MonthKey[],
  focus: MonthKey | null,
): MonthKey[] {
  // "YYYY-MM" sorts chronologically as a string.
  const sorted = [...new Set(months)].sort((a, b) => (a < b ? 1 : -1));
  if (focus === null || !sorted.includes(focus)) {
    return sorted;
  }
  return [focus, ...sorted.filter(m => m !== focus)];
}

/** Lower = scanned sooner. */
export function scanPriority(photo: Pick<Photo, 'name' | 'bucket'>): number {
  const hints = readHints(photo.name ?? '', photo.bucket ?? '');
  if (hints.screenshot) {
    return 0;
  }
  if (hints.sharedFrom !== null) {
    return 1;
  }
  return hints.camera ? 3 : 2;
}

/** The order a month's photos are scanned in. Stable for equal keys. */
export function orderPhotos(photos: readonly Photo[]): Photo[] {
  return photos
    .map((photo, index) => ({ photo, index, priority: scanPriority(photo) }))
    .sort(
      (a, b) =>
        a.priority - b.priority ||
        b.photo.takenAt - a.photo.takenAt ||
        a.index - b.index,
    )
    .map(entry => entry.photo);
}
