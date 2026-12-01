import React, {
  memo,
  type Ref,
  useCallback,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react';
import {
  type AccessibilityActionEvent,
  type NativeSyntheticEvent,
  StyleSheet as NativeStyleSheet,
  View,
} from 'react-native';

import { formatDate } from '@/lib/format';
import PhotoViewerNative, {
  Commands,
  type ViewerPhoto,
} from '@/native/specs/PhotoViewerNativeComponent';

import type { Photo } from '../api/mediaLibrary';

export interface PhotoPagerHandle {
  /** Shows page `index` immediately (no animation). */
  jumpTo: (index: number) => void;
  /** The page the pager is showing (its last settled or jumped-to page). */
  shownIndex: () => number;
  /** Animates the current photo back to 1×. */
  resetZoom: () => void;
}

export interface PhotoPagerProps {
  ref?: Ref<PhotoPagerHandle>;
  photos: readonly Photo[];
  currentIndex: number;
  initialIndex: number;
  /** Pages kept rendered either side of the current one (0 = only it). */
  preloadPages: number;
  /** Hidden from screen readers while the details panel covers it. */
  accessibilityHidden: boolean;
  /** The pager settled on page `index`. */
  onIndexChange: (index: number) => void;
  onTap: () => void;
  /** The current photo left / returned to 1×. */
  onZoomChange: (zoomed: boolean) => void;
  /** Upward swipe at 1×: show the details panel. */
  onSwipeUp: () => void;
  /** Downward swipe at 1×: close the viewer. */
  onDismiss: () => void;
}

const ACCESSIBILITY_ACTIONS = [
  { name: 'increment', label: 'Next photo' },
  { name: 'decrement', label: 'Previous photo' },
];

type IndexEvent = NativeSyntheticEvent<{ index: number }>;
type ZoomEvent = NativeSyntheticEvent<{ zoomed: boolean }>;

/**
 * The photo viewer's pager: a native Android view (PhotoViewerView.kt). All
 * motion runs natively on library code: Compose's HorizontalPager pages with
 * the system's fling/snap physics, and Telephoto zooms (pinch, double tap,
 * pan; a zoomed pan past the edge carries on to the next photo). Vertical
 * swipes at 1× open details (up) or close the viewer (down).
 *
 * Its pages are keyed by photo id, so loading more photos or inserting new
 * ones never moves it off the current photo.
 */
export const PhotoPager = memo(function PhotoPagerView({
  ref,
  photos,
  currentIndex,
  initialIndex,
  preloadPages,
  accessibilityHidden,
  onIndexChange,
  onTap,
  onZoomChange,
  onSwipeUp,
  onDismiss,
}: PhotoPagerProps) {
  const nativeRef = useRef<React.ElementRef<typeof PhotoViewerNative>>(null);
  const shownIndex = useRef(initialIndex);

  const jumpTo = useCallback((index: number) => {
    shownIndex.current = index;
    if (nativeRef.current) {
      Commands.setIndex(nativeRef.current, index);
    }
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      jumpTo,
      shownIndex: () => shownIndex.current,
      resetZoom: () => {
        if (nativeRef.current) {
          Commands.resetZoom(nativeRef.current);
        }
      },
    }),
    [jumpTo],
  );

  const nativePhotos = useMemo<ViewerPhoto[]>(
    () =>
      photos.map(photo => ({
        id: photo.id,
        uri: photo.uri,
        label: `Photo from ${formatDate(photo.takenAt)}`,
      })),
    [photos],
  );

  const handleIndexChange = useCallback(
    (event: IndexEvent) => {
      shownIndex.current = event.nativeEvent.index;
      onIndexChange(event.nativeEvent.index);
    },
    [onIndexChange],
  );
  const handleZoomChange = useCallback(
    (event: ZoomEvent) => onZoomChange(event.nativeEvent.zoomed),
    [onZoomChange],
  );

  // Screen-reader paging (swipe up/down on the focused pager).
  const onAccessibilityAction = useCallback(
    (event: AccessibilityActionEvent) => {
      const step =
        event.nativeEvent.actionName === 'increment'
          ? 1
          : event.nativeEvent.actionName === 'decrement'
          ? -1
          : 0;
      const target = currentIndex + step;
      if (step !== 0 && target >= 0 && target < photos.length) {
        // The pager reports the new page through onIndexChange.
        jumpTo(target);
      }
    },
    [currentIndex, photos.length, jumpTo],
  );

  return (
    <View
      style={styles.fill}
      // Never flattened away: toggling importantForAccessibility would
      // otherwise add/remove this view natively, re-parenting the viewer
      // (a full native teardown and rebuild each time details open/close).
      collapsable={false}
      importantForAccessibility={
        accessibilityHidden ? 'no-hide-descendants' : 'auto'
      }
      accessibilityRole="adjustable"
      accessibilityLabel="Photos"
      accessibilityValue={{
        text: `${currentIndex + 1} of ${photos.length}`,
      }}
      accessibilityActions={ACCESSIBILITY_ACTIONS}
      onAccessibilityAction={onAccessibilityAction}
    >
      <PhotoViewerNative
        ref={nativeRef}
        style={styles.fill}
        photos={nativePhotos}
        initialIndex={initialIndex}
        preloadPages={preloadPages}
        onIndexChange={handleIndexChange}
        onPhotoTap={onTap}
        onZoomChange={handleZoomChange}
        onSwipeUp={onSwipeUp}
        onDismiss={onDismiss}
      />
    </View>
  );
});

const styles = NativeStyleSheet.create({
  fill: { flex: 1 },
});
