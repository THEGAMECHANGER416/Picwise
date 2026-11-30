import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { StyleSheet as NativeStyleSheet, View } from 'react-native';
import type { OnLoadEvent } from '@d11/react-native-fast-image';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { type SharedValue, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import {
  type CommonZoomState,
  fitContainer,
  ResumableZoom,
  type ResumableZoomRefType,
} from 'react-native-zoom-toolkit';

import { CachedImage } from '@/components';
import { formatDate } from '@/lib/format';

import type { Photo } from '../api/mediaLibrary';
import {
  progressForDrag,
  settleTo,
  shouldEndOpen,
} from '../detailsPanelMotion';

const MAX_SCALE = 5;
/** Above this scale the photo counts as zoomed (paging/swipe-up pause). */
const ZOOMED_SCALE = 1.01;
/** Upward travel (dp) before a one-finger swipe starts pulling up details. */
const SWIPE_UP_SLOP = 10;

export interface ZoomablePhotoPageProps {
  photo: Photo;
  width: number;
  height: number;
  /** The page on screen. Others reset their zoom and ignore swipe-up. */
  isCurrent: boolean;
  onTap: () => void;
  /** Details panel progress (0…1), driven directly by the swipe-up. */
  detailsProgress: SharedValue<number>;
  /** Measured details panel height (dp). */
  detailsHeight: SharedValue<number>;
  /** Called on JS once a swipe-up settles open or closed. */
  onDetailsSettled: (open: boolean) => void;
  /**
   * The current page registers its "zoom back out" here (Android back resets
   * zoom before leaving the viewer); it unregisters with null.
   */
  registerZoomReset: (reset: (() => void) | null) => void;
  onZoomChange: (zoomed: boolean) => void;
}

/**
 * One viewer page: react-native-zoom-toolkit's ResumableZoom (pinch, double
 * tap, pan, fling; zoom *stays* where you leave it) around a cached image.
 *
 * Gesture ownership, so nothing fights the native pager:
 * - At 1×, pan is disabled: horizontal swipes belong to the pager.
 * - Once zoomed, pan is enabled and the viewer locks paging (onZoomChange).
 * - A one-finger upward swipe (1× only) pulls the details panel up with the
 *   finger (UI thread, no JS per frame) and settles on release by distance or
 *   flick velocity. It fails as soon as the finger moves sideways, so paging
 *   always wins horizontally.
 *
 * Threading (per zoom-toolkit): `onUpdate` runs on the UI thread (worklet);
 * `onTap` is delivered on JS. JS hears about zoom only when it crosses 1×.
 */
export const ZoomablePhotoPage = memo(function ZoomablePhotoPageView({
  photo,
  width,
  height,
  isCurrent,
  onTap,
  detailsProgress,
  detailsHeight,
  onDetailsSettled,
  onZoomChange,
  registerZoomReset,
}: ZoomablePhotoPageProps) {
  const zoomRef = useRef<ResumableZoomRefType>(null);
  const [zoomed, setZoomed] = useState(false);
  const zoomedOnUI = useSharedValue(false);
  // Fallback when MediaStore had no dimensions: the decoded image's own size.
  const [decodedRatio, setDecodedRatio] = useState<number | null>(null);

  const reportZoom = useCallback(
    (next: boolean) => {
      setZoomed(next);
      onZoomChange(next);
    },
    [onZoomChange],
  );

  const onUpdate = useCallback(
    (state: CommonZoomState<number>) => {
      'worklet';
      const next = state.scale > ZOOMED_SCALE;
      if (next !== zoomedOnUI.value) {
        zoomedOnUI.value = next;
        scheduleOnRN(reportZoom, next);
      }
    },
    [zoomedOnUI, reportZoom],
  );

  // Leaving a page resets it, like system galleries.
  useEffect(() => {
    if (!isCurrent) {
      zoomRef.current?.reset(false);
      return;
    }
    registerZoomReset(() => zoomRef.current?.reset(true));
    return () => registerZoomReset(null);
  }, [isCurrent, registerZoomReset]);

  // A zoomed page removed from under the viewer (deleted, reloaded) must not
  // leave the pager locked.
  const zoomedRef = useRef(false);
  zoomedRef.current = zoomed;
  useEffect(
    () => () => {
      if (zoomedRef.current) {
        onZoomChange(false);
      }
    },
    [onZoomChange],
  );

  const swipeUp = usePanGesture({
    enabled: isCurrent && !zoomed,
    maxPointers: 1,
    activeOffsetY: -SWIPE_UP_SLOP,
    // A sideways drift fails the swipe-up early, so a diagonal swipe ends
    // up as a page turn, never both (whichever claims the touch first
    // cancels the other).
    failOffsetX: [-SWIPE_UP_SLOP, SWIPE_UP_SLOP],
    onUpdate: event => {
      'worklet';
      detailsProgress.value = progressForDrag(
        0,
        event.translationY,
        detailsHeight.value,
      );
    },
    onDeactivate: event => {
      'worklet';
      const open = shouldEndOpen(detailsProgress.value, event.velocityY);
      detailsProgress.value = settleTo(
        open,
        event.velocityY,
        detailsHeight.value,
      );
      scheduleOnRN(onDetailsSettled, open);
    },
  });

  // The photo on screen decodes ahead of its preloading neighbours.
  const source = useMemo(
    () => ({
      uri: photo.uri,
      priority: isCurrent
        ? CachedImage.priority.high
        : CachedImage.priority.normal,
    }),
    [photo.uri, isCurrent],
  );
  const hasSize = photo.width > 0 && photo.height > 0;
  const imageSize = useMemo(() => {
    const aspectRatio = hasSize
      ? photo.width / photo.height
      : decodedRatio ?? 1;
    return fitContainer(aspectRatio, { width, height });
  }, [hasSize, photo.width, photo.height, decodedRatio, width, height]);
  const onLoad = useCallback(
    (event: OnLoadEvent) => {
      const { width: w, height: h } = event.nativeEvent;
      if (!hasSize && w > 0 && h > 0) {
        setDecodedRatio(w / h);
      }
    },
    [hasSize],
  );

  return (
    <GestureDetector gesture={swipeUp}>
      <View style={styles.page}>
        <ResumableZoom
          ref={zoomRef}
          maxScale={MAX_SCALE}
          panEnabled={zoomed}
          onTap={onTap}
          onUpdate={onUpdate}
        >
          <CachedImage
            source={source}
            style={imageSize}
            resizeMode={CachedImage.resizeMode.contain}
            onLoad={hasSize ? undefined : onLoad}
            accessibilityLabel={`Photo from ${formatDate(photo.takenAt)}`}
          />
        </ResumableZoom>
      </View>
    </GestureDetector>
  );
});

/** Theme-independent layout (media pages are always on black). */
const styles = NativeStyleSheet.create({
  page: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
