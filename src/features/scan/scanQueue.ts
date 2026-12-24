import { clutterConfig } from '@/config/clutterConfig';
import { readHints } from '@/features/classifier/photoContext';
import type { Photo } from '@/features/gallery/api/mediaLibrary';

/**
 * Scan order, as pure functions (unit-tested): the photos with the most space
 * to win first. By size alone the AI would start with the big camera photos,
 * which are mostly keepers, and find the first clutter after a long wait.
 */

/** The bytes a photo is expected to free, guessed before the AI sees it. */
export function scanValue(
  photo: Pick<Photo, 'name' | 'bucket' | 'sizeBytes'>,
  chances = clutterConfig.scanOrder,
): number {
  const hints = readHints(photo.name ?? '', photo.bucket ?? '');
  const chance = hints.screenshot
    ? chances.screenshot
    : hints.sharedFrom !== null
    ? chances.shared
    : hints.camera
    ? chances.camera
    : chances.other;
  return Math.max(0, photo.sizeBytes) * chance;
}

/** Most to win first, then newest first. Stable for equal photos. */
export function orderForScan(
  photos: readonly Photo[],
  chances = clutterConfig.scanOrder,
): Photo[] {
  return photos
    .map(photo => ({ photo, value: scanValue(photo, chances) }))
    .sort((a, b) => b.value - a.value || b.photo.takenAt - a.photo.takenAt)
    .map(entry => entry.photo);
}
