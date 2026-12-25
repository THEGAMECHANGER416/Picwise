import {
  fetchPhotos,
  MAX_PAGE_SIZE,
  type Photo,
} from '@/features/gallery/api/mediaLibrary';
import { usePhotoAccessStore } from '@/features/permissions/usePhotoAccess';

import { useDecisionsStore } from './decisionsStore';
import { pendingFinds } from './finds';
import { forgetPhotos } from './forgetPhotos';
import { orderForScan } from './scanQueue';
import { isSettled } from './scanRecord';
import { recordOf, useScanResultsStore } from './scanResultsStore';

export interface LibraryTotals {
  count: number;
  bytes: number;
}

/**
 * Every photo on the phone, in the order the AI should check them. Loaded
 * once and kept until `invalidate()` (the library changed).
 */
export interface LibraryIndex {
  /** Forgets the list; a load still running counts as outdated. */
  invalidate: () => void;
  /**
   * Loads the list, or resolves at once when it is there. Null: the library
   * changed meanwhile, ask again. Rejects with an AppError.
   */
  load: () => Promise<LibraryTotals | null>;
  /** False from `invalidate()` until the next load is through. */
  isLoaded: () => boolean;
  /** The next photo to scan; null when all are done (or not loaded). */
  next: () => Photo | null;
  /** The photo likely to follow `photo`. */
  after: (photo: Photo) => Photo | null;
  /** Moves the photo at the front to the back: tried again later. */
  defer: (photo: Photo) => void;
}

async function fetchAll(isCurrent: () => boolean): Promise<Photo[] | null> {
  const photos: Photo[] = [];
  let cursor: string | null = null;
  do {
    const page = await fetchPhotos(MAX_PAGE_SIZE, cursor);
    if (!isCurrent()) {
      return null;
    }
    photos.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor !== null);
  return photos;
}

/**
 * Photos deleted elsewhere (another app, the system) drop out of the deck and
 * Review. Kept photos stay remembered: with Android's "Select photos" access
 * a photo can be hidden from us for a while, and must not be suggested again.
 *
 * With that access (or an empty list) a missing photo may well still exist,
 * so scan results are kept too, except for clutter that would become a card:
 * scanning thousands of photos again takes hours.
 */
function forgetMissing(photos: readonly Photo[]) {
  const ids = new Set(photos.map(p => p.id));
  const { marked, forget } = useDecisionsStore.getState();
  forget(new Set([...marked.keys()].filter(id => !ids.has(id))));

  const results = useScanResultsStore.getState();
  const mayBeHidden =
    photos.length === 0 || usePhotoAccessStore.getState().access === 'limited';
  if (!mayBeHidden) {
    results.retain(photos);
    return;
  }
  const { photos: finds } = pendingFinds(
    results.byMonth,
    useDecisionsStore.getState(),
    Date.now(),
  );
  forgetPhotos(new Set(finds.map(f => f.photo.id).filter(id => !ids.has(id))));
}

function isScanned(photo: Photo): boolean {
  return isSettled(recordOf(useScanResultsStore.getState().byMonth, photo));
}

export function createLibraryIndex(): LibraryIndex {
  let generation = 0;
  let loaded = false;
  let loading: Promise<LibraryTotals | null> | null = null;
  /** Scan order; everything before `head` is done. */
  let queue: Photo[] = [];
  let head = 0;

  async function read(id: number): Promise<LibraryTotals | null> {
    const photos = await fetchAll(() => id === generation);
    if (photos === null) {
      return null;
    }
    forgetMissing(photos);
    queue = orderForScan(photos.filter(p => !isScanned(p)));
    head = 0;
    loaded = true;
    return {
      count: photos.length,
      bytes: photos.reduce((sum, p) => sum + p.sizeBytes, 0),
    };
  }

  return {
    invalidate: () => {
      generation += 1;
      loaded = false;
      loading = null;
      queue = [];
      head = 0;
    },
    load: () => {
      if (loading === null) {
        const id = generation;
        const attempt = read(id);
        loading = attempt;
        attempt.catch(() => {
          if (loading === attempt) {
            loading = null; // the next call tries again
          }
        });
      }
      return loading;
    },
    isLoaded: () => loaded,
    next: () => {
      while (head < queue.length && isScanned(queue[head]!)) {
        head += 1;
      }
      return queue[head] ?? null;
    },
    after: photo => {
      for (let i = head; i < queue.length; i++) {
        const candidate = queue[i]!;
        if (candidate.id !== photo.id && !isScanned(candidate)) {
          return candidate;
        }
      }
      return null;
    },
    defer: photo => {
      if (queue[head]?.id === photo.id) {
        queue.push(queue[head]!);
        head += 1;
      }
    },
  };
}
