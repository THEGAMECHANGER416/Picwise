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
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  StyleSheet as NativeStyleSheet,
  View,
} from 'react-native';
import {
  FlashList,
  type FlashListRef,
  type ListRenderItem,
} from '@shopify/flash-list';
import type { SharedValue } from 'react-native-reanimated';

import type { Photo } from '../api/mediaLibrary';
import { ZoomablePhotoPage } from './ZoomablePhotoPage';

export interface PhotoPagerHandle {
  /** Shows page `index` immediately (no animation). */
  jumpTo: (index: number) => void;
  /** True while the user is dragging or the page is still settling. */
  isMoving: () => boolean;
}

export interface PhotoPagerProps {
  ref?: Ref<PhotoPagerHandle>;
  photos: readonly Photo[];
  currentIndex: number;
  initialIndex: number;
  /**
   * Render-ahead distance in pages (0 = only the current one). FlashList
   * splits its buffer ~30/70 behind/ahead, so 1 means about one page behind
   * and two ahead (the usual swipe direction).
   */
  preloadPages: number;
  /** Measured page size (each page fills it). */
  pageWidth: number;
  pageHeight: number;
  /** False while the current photo is zoomed (drags pan the photo instead). */
  scrollEnabled: boolean;
  /** Hidden from screen readers while the details panel covers it. */
  accessibilityHidden: boolean;
  /** A swipe settled on page `index`. */
  onIndexChange: (index: number) => void;
  onTap: () => void;
  onZoomChange: (zoomed: boolean) => void;
  registerZoomReset: (reset: (() => void) | null) => void;
  detailsProgress: SharedValue<number>;
  detailsHeight: SharedValue<number>;
  onDetailsSettled: (open: boolean) => void;
}

const keyExtractor = (photo: Photo) => photo.id;
/** A drag with no end event for this long was cancelled by the system. */
const STALE_DRAG_MS = 1500;
const ACCESSIBILITY_ACTIONS = [
  { name: 'increment', label: 'Next photo' },
  { name: 'decrement', label: 'Previous photo' },
];

/**
 * Horizontal paging over the whole gallery list, virtualized by FlashList:
 * only the current page (plus `preloadPages` either side) exists, whatever
 * the list size, so opening the viewer costs the same with 60 photos loaded
 * or 10,000. Snapping is the native ScrollView's `pagingEnabled`.
 *
 * Pages are keyed by photo inside each recycled cell, so a recycled cell
 * always starts a fresh zoom state. FlashList keeps the visible page in place
 * when photos are inserted before it (maintainVisibleContentPosition).
 */
export const PhotoPager = memo(function PhotoPagerView({
  ref,
  photos,
  currentIndex,
  initialIndex,
  preloadPages,
  pageWidth,
  pageHeight,
  scrollEnabled,
  accessibilityHidden,
  onIndexChange,
  onTap,
  onZoomChange,
  registerZoomReset,
  detailsProgress,
  detailsHeight,
  onDetailsSettled,
}: PhotoPagerProps) {
  const listRef = useRef<FlashListRef<Photo>>(null);
  // When the current drag began (0 = not dragging). A drag cancelled by the
  // system (shade pulled, app backgrounded) never reports its end, so a stale
  // flag expires instead of blocking re-alignment forever.
  const dragStartedAt = useRef(0);

  const jumpTo = useCallback(
    (index: number) =>
      listRef.current?.scrollToOffset({
        offset: index * pageWidth,
        animated: false,
      }),
    [pageWidth],
  );

  useImperativeHandle(
    ref,
    () => ({
      jumpTo,
      isMoving: () =>
        dragStartedAt.current > 0 &&
        Date.now() - dragStartedAt.current < STALE_DRAG_MS,
    }),
    [jumpTo],
  );

  const pageStyle = useMemo(
    () => ({ width: pageWidth, height: pageHeight }),
    [pageWidth, pageHeight],
  );

  const renderItem = useCallback<ListRenderItem<Photo>>(
    ({ item, index }) => (
      // Only the current page is reachable by TalkBack: focusing a preloaded
      // neighbour would scroll it into view without the viewer knowing.
      <View
        style={pageStyle}
        importantForAccessibility={
          index === currentIndex ? 'auto' : 'no-hide-descendants'
        }
      >
        <ZoomablePhotoPage
          key={item.id}
          photo={item}
          width={pageWidth}
          height={pageHeight}
          isCurrent={index === currentIndex}
          onTap={onTap}
          onZoomChange={onZoomChange}
          registerZoomReset={registerZoomReset}
          detailsProgress={detailsProgress}
          detailsHeight={detailsHeight}
          onDetailsSettled={onDetailsSettled}
        />
      </View>
    ),
    [
      pageStyle,
      pageWidth,
      pageHeight,
      currentIndex,
      onTap,
      onZoomChange,
      registerZoomReset,
      detailsProgress,
      detailsHeight,
      onDetailsSettled,
    ],
  );

  const onDragStart = useCallback(() => {
    dragStartedAt.current = Date.now();
  }, []);
  const onSettle = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      dragStartedAt.current = 0;
      if (pageWidth > 0) {
        onIndexChange(
          Math.round(event.nativeEvent.contentOffset.x / pageWidth),
        );
      }
    },
    [pageWidth, onIndexChange],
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
        jumpTo(target);
        onIndexChange(target);
      }
    },
    [currentIndex, photos.length, jumpTo, onIndexChange],
  );

  return (
    <View
      style={styles.fill}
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
      <FlashList
        ref={listRef}
        data={photos}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        extraData={currentIndex}
        horizontal
        pagingEnabled
        initialScrollIndex={initialIndex}
        drawDistance={pageWidth * preloadPages}
        scrollEnabled={scrollEnabled}
        showsHorizontalScrollIndicator={false}
        overScrollMode="never"
        onScrollBeginDrag={onDragStart}
        onMomentumScrollEnd={onSettle}
      />
    </View>
  );
});

const styles = NativeStyleSheet.create({
  fill: { flex: 1 },
});
