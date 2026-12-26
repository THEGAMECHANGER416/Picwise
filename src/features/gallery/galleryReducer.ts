import type { AppError } from '@/lib/errors';

import type { LibraryStats, Photo, PhotoPage } from './api/mediaLibrary';

export interface GalleryState {
  /** idle → loading → ready | error. A background reload keeps 'ready'. */
  status: 'idle' | 'loading' | 'ready' | 'error';
  photos: Photo[];
  /** Whole-library totals; loaded independently of the photo pages. */
  stats: LibraryStats | null;
  cursor: string | null;
  hasMore: boolean;
  loadingMore: boolean;
  refreshing: boolean;
  /** Last load error (cleared by the next load attempt or success). */
  error: AppError | null;
}

export type GalleryAction =
  | { type: 'load/start' }
  | { type: 'refresh/start' }
  | { type: 'load/success'; page: PhotoPage }
  | { type: 'load/failure'; error: AppError }
  | { type: 'more/start' }
  | { type: 'more/success'; page: PhotoPage }
  | { type: 'more/failure' }
  | { type: 'stats/success'; stats: LibraryStats }
  /** Optimistic removal after a confirmed trash/delete (native reload follows). */
  | { type: 'photos/removed'; ids: ReadonlySet<string> }
  /** In-flight requests were abandoned: clear their progress flags. */
  | { type: 'sync/cancelled' }
  /** Photos are no longer readable (access revoked): forget everything. */
  | { type: 'sync/reset' };

export const initialGalleryState: GalleryState = {
  status: 'idle',
  photos: [],
  stats: null,
  cursor: null,
  hasMore: false,
  loadingMore: false,
  refreshing: false,
  error: null,
};

/** Appends a page, dropping ids already present (defensive: keys must be unique). */
function appendUnique(photos: Photo[], items: readonly Photo[]): Photo[] {
  if (items.length === 0) {
    return photos;
  }
  const seen = new Set(photos.map(photo => photo.id));
  const fresh = items.filter(photo => !seen.has(photo.id));
  return fresh.length === 0 ? photos : photos.concat(fresh);
}

function samePhoto(a: Photo, b: Photo): boolean {
  return (
    a.uri === b.uri &&
    a.width === b.width &&
    a.height === b.height &&
    a.sizeBytes === b.sizeBytes &&
    a.takenAt === b.takenAt &&
    a.mimeType === b.mimeType &&
    a.bucket === b.bucket &&
    a.name === b.name
  );
}

/**
 * The reloaded list, deduplicated by id, reusing the previous object for any
 * photo that didn't change. Memoised tiles and viewer pages compare by
 * reference, so a background reload re-renders only what actually changed.
 * Returns `previous` itself when nothing changed at all.
 */
function reconcile(previous: Photo[], items: readonly Photo[]): Photo[] {
  const byId = new Map(previous.map(photo => [photo.id, photo]));
  const seen = new Set<string>();
  const next: Photo[] = [];
  let identical = items.length === previous.length;
  for (const item of items) {
    if (seen.has(item.id)) {
      continue;
    }
    seen.add(item.id);
    const old = byId.get(item.id);
    const photo = old && samePhoto(old, item) ? old : item;
    if (photo !== previous[next.length]) {
      identical = false;
    }
    next.push(photo);
  }
  return identical && next.length === previous.length ? previous : next;
}

export function galleryReducer(
  state: GalleryState,
  action: GalleryAction,
): GalleryState {
  switch (action.type) {
    case 'load/start':
      return { ...state, status: 'loading', error: null };

    case 'refresh/start':
      return { ...state, refreshing: true, error: null };

    case 'load/success':
      return {
        ...state,
        status: 'ready',
        photos: reconcile(state.photos, action.page.items),
        cursor: action.page.nextCursor,
        hasMore: action.page.nextCursor !== null,
        loadingMore: false,
        refreshing: false,
        error: null,
      };

    case 'load/failure':
      return {
        ...state,
        // Keep showing loaded photos if a background reload fails.
        status: state.photos.length > 0 ? 'ready' : 'error',
        error: action.error,
        loadingMore: false,
        refreshing: false,
      };

    case 'more/start':
      return { ...state, loadingMore: true };

    case 'more/success':
      return {
        ...state,
        photos: appendUnique(state.photos, action.page.items),
        cursor: action.page.nextCursor,
        hasMore: action.page.nextCursor !== null,
        loadingMore: false,
      };

    // A failed "next page" keeps what's on screen; scrolling retries it.
    case 'more/failure':
      return { ...state, loadingMore: false };

    case 'stats/success':
      return { ...state, stats: action.stats };

    case 'photos/removed': {
      let removedBytes = 0;
      const photos = state.photos.filter(photo => {
        if (action.ids.has(photo.id)) {
          removedBytes += photo.sizeBytes;
          return false;
        }
        return true;
      });
      const removedCount = state.photos.length - photos.length;
      if (removedCount === 0) {
        return state;
      }
      return {
        ...state,
        photos,
        stats: state.stats && {
          count: Math.max(0, state.stats.count - removedCount),
          totalBytes: Math.max(0, state.stats.totalBytes - removedBytes),
        },
      };
    }

    case 'sync/cancelled':
      return state.loadingMore || state.refreshing
        ? { ...state, loadingMore: false, refreshing: false }
        : state;

    case 'sync/reset':
      return initialGalleryState;
  }
}
