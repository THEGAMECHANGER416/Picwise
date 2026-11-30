import {
  type RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import type { Photo } from './api/mediaLibrary';
import type { PhotoPagerHandle } from './components/PhotoPager';
import { useGalleryStore } from './galleryStore';

/** Load the next gallery page when this close to the end of what's loaded. */
const PREFETCH_DISTANCE = 8;

export interface ViewerPosition {
  /** Page the pager starts on. */
  initialIndex: number;
  /** The photo asked for wasn't in the list when the viewer opened. */
  missingOnOpen: boolean;
  /** -1 only when the list is empty. */
  currentIndex: number;
  current: Photo | undefined;
  /** Feed the pager's settled page here. */
  onIndexChange: (index: number) => void;
}

/**
 * Which photo the viewer shows, tracked by *id* (not index) so reloads that
 * insert photos before it, or deletes, never swap the photo under the user:
 * - the list changes (insertions, deletions) → the pager is re-aligned on the
 *   current photo, unless the user is mid-swipe;
 * - the photo disappears → whichever photo now sits at its position takes
 *   over (the next one, or the previous one at the end of the list);
 * - paging near the end loads the next gallery page.
 */
export function useViewerPosition(
  photos: readonly Photo[],
  photoId: string,
  pagerRef: RefObject<PhotoPagerHandle | null>,
): ViewerPosition {
  const loadMore = useGalleryStore(s => s.loadMore);

  const [initial] = useState(() => {
    const index = useGalleryStore
      .getState()
      .photos.findIndex(p => p.id === photoId);
    return { page: Math.max(0, index), missing: index < 0 };
  });
  const [currentId, setCurrentId] = useState(photoId);
  const lastIndex = useRef(initial.page);

  const foundIndex = useMemo(
    () => photos.findIndex(p => p.id === currentId),
    [photos, currentId],
  );
  const currentIndex =
    foundIndex >= 0
      ? foundIndex
      : Math.min(lastIndex.current, photos.length - 1);
  const current = currentIndex >= 0 ? photos[currentIndex] : undefined;

  useEffect(() => {
    if (currentIndex >= 0) {
      lastIndex.current = currentIndex;
    }
  }, [currentIndex]);

  // Our photo was removed: adopt whichever photo now sits at its position.
  useEffect(() => {
    if (foundIndex < 0 && current) {
      setCurrentId(current.id);
    }
  }, [foundIndex, current]);

  // After the list changes under us, show the current photo again (the
  // pager's own anchoring can land on a neighbour after a delete). Skipped on
  // mount (initialIndex handles it) and while the user is swiping.
  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    if (currentIndex >= 0 && !pagerRef.current?.isMoving()) {
      pagerRef.current?.jumpTo(currentIndex);
    }
  }, [photos, currentIndex, pagerRef]);

  const onIndexChange = useCallback(
    (index: number) => {
      const list = useGalleryStore.getState().photos;
      const photo = list[Math.min(Math.max(index, 0), list.length - 1)];
      if (photo) {
        setCurrentId(photo.id);
      }
      if (index >= list.length - PREFETCH_DISTANCE) {
        loadMore();
      }
    },
    [loadMore],
  );

  return {
    initialIndex: initial.page,
    missingOnOpen: initial.missing,
    currentIndex,
    current,
    onIndexChange,
  };
}
