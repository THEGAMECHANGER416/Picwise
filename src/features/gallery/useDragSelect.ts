import { useCallback, useEffect, useRef } from 'react';
import { AccessibilityInfo } from 'react-native';
import {
  GestureStateManager,
  usePanGesture,
} from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { haptics } from '@/lib/haptics';

import type { Photo } from './api/mediaLibrary';
import { cellsOnPath, type GridGeometry, indexAtPoint } from './selection';
import { useSelectionStore } from './selectionStore';

/**
 * Hold this long before a press turns into a drag-select: Android's own
 * long-press timeout, so a tap (open photo) and a hold (select) feel clearly
 * different. Once it triggers, dragging responds immediately.
 */
const LONG_PRESS_MS = 400;
/** A tap that ends a drag must not toggle the tile it lands on. */
const POST_DRAG_TAP_GUARD_MS = 350;

interface DragSelectOptions {
  photos: readonly Photo[];
  /** Grid layout, minus the live values this hook tracks itself. */
  layout: Pick<GridGeometry, 'columns' | 'cellSize'> & {
    topInset: number;
    /** Horizontal safe-area inset (landscape cutout / side nav bar). */
    leftInset: number;
  };
}

/** Everything the UI-thread hit-test needs, mirrored from JS. */
interface HitGeometry {
  columns: number;
  cellSize: number;
  topInset: number;
  leftInset: number;
  itemCount: number;
}

/**
 * Long-press a tile (firm haptic), then drag across visible tiles: every tile
 * the finger passes over is selected (or, if the drag started on a selected
 * tile, deselected). The list doesn't scroll during a drag, so the tile under
 * the finger is always exactly the one being (de)selected.
 *
 * Threading: the gesture runs on the UI thread. Every finger move is
 * hit-tested there (a few arithmetic ops); JS hears only when the finger
 * enters a *new* tile, so a busy JS thread can't make the drag lag and JS
 * isn't flooded with move events. Selection changes re-render only the
 * affected tiles (per-tile store subscriptions).
 *
 * There is no maintained library for grid drag-select, so this composes the
 * standard pieces: Gesture Handler's long-press pan, FlashList's scroll
 * events, and the selection store; only the hit-test math (./selection,
 * unit-tested) is ours.
 */
export function useDragSelect({ photos, layout }: DragSelectOptions) {
  const livePhotos = useRef(photos);
  livePhotos.current = photos;
  const columnsRef = useRef(layout.columns);
  columnsRef.current = layout.columns;

  // ---- UI-thread mirrors -------------------------------------------------
  // Written whole from JS (never read-merge-written: a JS read can trail
  // pending UI-thread writes). The header is measured separately.
  const geometry = useSharedValue<HitGeometry>({
    ...layout,
    itemCount: photos.length,
  });
  const headerHeight = useSharedValue(0);
  const scrollY = useSharedValue(0);
  /** Tile the finger is on during a drag; -1 when not dragging. */
  const lastIndex = useSharedValue(-1);

  const { columns, cellSize, topInset, leftInset } = layout;
  useEffect(() => {
    geometry.value = {
      columns,
      cellSize,
      topInset,
      leftInset,
      itemCount: photos.length,
    };
  }, [geometry, columns, cellSize, topInset, leftInset, photos.length]);

  // ---- JS side: selection + feedback -------------------------------------
  const selectMode = useRef(true);
  const dragEndedAt = useRef(0);
  // In the store: the list locks its scrolling and background reloads wait.
  const setDragging = useSelectionStore(s => s.setDragging);
  // Unmounting mid-drag (e.g. navigation) must not leave the flag stuck.
  useEffect(() => () => setDragging(false), [setDragging]);

  /** Applies the drag mode to these cells; ticks once if anything changed. */
  const applyCells = useCallback((indexes: readonly number[]) => {
    const targets = indexes
      .map(i => livePhotos.current[i])
      .filter((photo): photo is Photo => photo !== undefined);
    if (useSelectionStore.getState().apply(targets, selectMode.current) > 0) {
      haptics.selection();
    }
  }, []);

  const startDrag = useCallback(
    (index: number) => {
      const photo = livePhotos.current[index];
      if (!photo) {
        return;
      }
      // Starting on a selected tile means "deselect what I drag over".
      selectMode.current = !useSelectionStore.getState().selected.has(photo.id);
      haptics.longPress();
      setDragging(true);
      useSelectionStore.getState().apply([photo], selectMode.current);
    },
    [setDragging],
  );

  const extendDrag = useCallback(
    (from: number, to: number) =>
      applyCells(cellsOnPath(from, to, columnsRef.current)),
    [applyCells],
  );

  const endDrag = useCallback(() => {
    dragEndedAt.current = Date.now();
    setDragging(false);
    // One announcement per drag (not one per tile) for screen readers.
    const count = useSelectionStore.getState().selected.size;
    AccessibilityInfo.announceForAccessibility(`${count} selected`);
  }, [setDragging]);

  /** A new touch: whatever it does, it isn't the end of the last drag. */
  const beginTouch = useCallback(() => {
    dragEndedAt.current = 0;
  }, []);

  // ---- gesture (UI thread) -----------------------------------------------
  const gesture = usePanGesture({
    activateAfterLongPress: LONG_PRESS_MS,
    enabled: photos.length > 0,
    // A press that isn't on a tile (header, Settings, banner, empty space)
    // must never become a drag: fail at once so their own taps still work.
    onBegin: event => {
      'worklet';
      if (
        hitTest(
          event.x,
          event.y,
          geometry.value,
          headerHeight.value,
          scrollY.value,
        ) === null
      ) {
        GestureStateManager.fail(event.handlerTag);
        return;
      }
      scheduleOnRN(beginTouch);
    },
    onActivate: event => {
      'worklet';
      const index = hitTest(
        event.x,
        event.y,
        geometry.value,
        headerHeight.value,
        scrollY.value,
      );
      if (index === null) {
        return;
      }
      lastIndex.value = index;
      scheduleOnRN(startDrag, index);
    },
    onUpdate: event => {
      'worklet';
      const from = lastIndex.value;
      if (from < 0) {
        return;
      }
      const index = hitTest(
        event.x,
        event.y,
        geometry.value,
        headerHeight.value,
        scrollY.value,
      );
      if (index === null || index === from) {
        return; // Only act when the finger enters a new tile.
      }
      lastIndex.value = index;
      scheduleOnRN(extendDrag, from, index);
    },
    onFinalize: () => {
      'worklet';
      if (lastIndex.value >= 0) {
        lastIndex.value = -1;
        scheduleOnRN(endDrag);
      }
    },
  });

  /** From the list's onScroll: the authoritative scroll offset. */
  const trackScroll = useCallback(
    (y: number) => {
      scrollY.value = y;
    },
    [scrollY],
  );

  /** From the list header's onLayout (the grid starts below it). */
  const trackHeaderHeight = useCallback(
    (height: number) => {
      headerHeight.value = height;
    },
    [headerHeight],
  );

  /** True right after a drag ended: the release must not count as a tap. */
  const justDragged = useCallback(
    () => Date.now() - dragEndedAt.current < POST_DRAG_TAP_GUARD_MS,
    [],
  );

  return { gesture, trackScroll, trackHeaderHeight, justDragged };
}

function hitTest(
  x: number,
  y: number,
  geometry: HitGeometry,
  headerHeight: number,
  scrollY: number,
): number | null {
  'worklet';
  return indexAtPoint(x - geometry.leftInset, y, {
    columns: geometry.columns,
    cellSize: geometry.cellSize,
    contentTop: geometry.topInset + headerHeight,
    scrollY,
    itemCount: geometry.itemCount,
  });
}
