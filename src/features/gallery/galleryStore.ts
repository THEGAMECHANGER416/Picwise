import { create } from 'zustand';

import { type AppError, toAppError } from '@/lib/errors';
import { logger } from '@/lib/logger';

import {
  fetchLibraryStats,
  fetchPhotos,
  MAX_PAGE_SIZE,
  type Photo,
} from './api/mediaLibrary';
import {
  type GalleryAction,
  galleryReducer,
  type GalleryState,
  initialGalleryState,
} from './galleryReducer';

export const PAGE_SIZE = 60;

/**
 * - initial: first load, shows the skeleton.
 * - refresh: pull-to-refresh, shows the spinner; the error is returned so the
 *   screen can tell the user.
 * - silent: background reconcile after a library change; no UI.
 */
export type LoadMode = 'initial' | 'refresh' | 'silent';

interface GalleryStore extends GalleryState {
  /** Resolves with the error if this load failed (and is still current). */
  load: (mode: LoadMode) => Promise<AppError | null>;
  loadMore: () => Promise<void>;
  removeLocally: (ids: ReadonlySet<string>) => void;
  /** Abandons in-flight requests (their responses are dropped). */
  cancelPending: () => void;
  /** Abandons requests and forgets all photos (access was revoked). */
  reset: () => void;
}

// List generation: bumping it makes every in-flight page response stale, so a
// slow old page can never land on top of a newer reload (or after a cancel).
let generation = 0;
// True while a (re)load of the current generation is in flight. Pagination
// waits for it: a "next page" computed from the old cursor would leave gaps
// or duplicates in the reloaded list.
let reloading = false;
// Stats have their own generation: they're independent of the list.
let statsGeneration = 0;

/**
 * Fetches from the top until at least `target` photos (or the end of the
 * library), in the largest pages native allows. Returns null if superseded.
 */
async function fetchTop(
  target: number,
  id: number,
): Promise<{ items: Photo[]; nextCursor: string | null } | null> {
  const items: Photo[] = [];
  let cursor: string | null = null;
  do {
    const page = await fetchPhotos(
      Math.min(MAX_PAGE_SIZE, Math.max(1, target - items.length)),
      cursor,
    );
    if (id !== generation) {
      return null;
    }
    items.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor !== null && items.length < target);
  return { items, nextCursor: cursor };
}

/**
 * Shared photo list + stats, read by the grid and the swipeable viewer (so
 * both see the same pages and deletions instantly). Not persisted: MediaStore
 * is the source of truth.
 */
export const useGalleryStore = create<GalleryStore>()((set, get) => {
  const dispatch = (action: GalleryAction) =>
    set(state => galleryReducer(state, action));

  const loadStats = async () => {
    const id = ++statsGeneration;
    try {
      const stats = await fetchLibraryStats();
      if (id === statsGeneration) {
        dispatch({ type: 'stats/success', stats });
      }
    } catch (error) {
      // The summary keeps its last value; the grid is unaffected.
      logger.warn('Library stats failed', { error });
    }
  };

  return {
    ...initialGalleryState,

    load: async mode => {
      const id = ++generation;
      reloading = true;
      if (mode === 'initial') {
        dispatch({ type: 'load/start' });
      } else if (mode === 'refresh') {
        dispatch({ type: 'refresh/start' });
      }
      // Stats run alongside and never hold up (or fail) the first paint.
      loadStats();

      // Reloads fetch everything already loaded, so the list never shrinks
      // under the user's scroll position and selections survive.
      const target =
        mode === 'initial'
          ? PAGE_SIZE
          : Math.max(PAGE_SIZE, get().photos.length);
      try {
        const page = await fetchTop(target, id);
        if (page === null) {
          return null;
        }
        dispatch({ type: 'load/success', page });
        return null;
      } catch (error) {
        if (id !== generation) {
          return null;
        }
        const appError = toAppError(error, 'MEDIA_QUERY_FAILED');
        logger.error('Gallery load failed', { error: appError, mode });
        dispatch({ type: 'load/failure', error: appError });
        return appError;
      } finally {
        if (id === generation) {
          reloading = false;
        }
      }
    },

    loadMore: async () => {
      const { status, hasMore, cursor, loadingMore } = get();
      if (
        reloading ||
        loadingMore ||
        status !== 'ready' ||
        !hasMore ||
        cursor === null
      ) {
        return;
      }
      const id = generation;
      dispatch({ type: 'more/start' });
      try {
        const page = await fetchPhotos(PAGE_SIZE, cursor);
        // Also require the cursor to be unchanged: the page must continue
        // exactly the list it was requested for.
        if (id === generation && get().cursor === cursor) {
          dispatch({ type: 'more/success', page });
        }
      } catch (error) {
        logger.warn('Gallery next page failed', { error });
        if (id === generation) {
          dispatch({ type: 'more/failure' });
        }
      }
    },

    removeLocally: ids => dispatch({ type: 'photos/removed', ids }),

    cancelPending: () => {
      generation++;
      statsGeneration++;
      reloading = false;
      dispatch({ type: 'sync/cancelled' });
    },

    reset: () => {
      generation++;
      statsGeneration++;
      reloading = false;
      dispatch({ type: 'sync/reset' });
    },
  };
});
