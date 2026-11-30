import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  Dimensions,
  type LayoutChangeEvent,
  PixelRatio,
  StyleSheet as NativeStyleSheet,
  View,
} from 'react-native';
import { SystemBars } from 'react-native-edge-to-edge';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import type { RootStackScreenProps } from '@/app/navigation/types';

import { PhotoDetailsPanel } from './components/PhotoDetailsPanel';
import { PhotoPager, type PhotoPagerHandle } from './components/PhotoPager';
import { ViewerChrome } from './components/ViewerChrome';
import { settleTo } from './detailsPanelMotion';
import { useGalleryStore } from './galleryStore';
import { useDeletePhotos } from './useDeletePhotos';
import { useViewerPosition } from './useViewerPosition';

type Props = RootStackScreenProps<'PhotoViewer'>;

/** Pages rendered either side of the current one, once the open settles. */
const PRELOAD_PAGES = 1;
/** Photo grows into place while the screen fades in. */
const OPEN_SCALE_FROM = 0.94;
const OPEN_DURATION_MS = 180;
const openEasing = Easing.out(Easing.cubic);
/** If the native transition event never arrives (e.g. no animation). */
const SETTLE_FALLBACK_MS = 400;

/**
 * Full-screen viewer over the shared gallery list (it pages through exactly
 * what the grid shows, loading more as you go).
 *
 * Opening feels instant: native-stack starts its transition only after this
 * screen's first frame, so that frame holds just the tapped photo. Neighbour
 * pages and the details panel mount once the transition has finished, while
 * the photo eases into place on the UI thread.
 *
 * Composition:
 * - useViewerPosition: current photo by id (robust to reloads/deletes);
 * - PhotoPager: virtualized paging (FlashList), only nearby pages exist;
 * - ViewerChrome: overlay controls (tap toggles immersive mode);
 * - PhotoDetailsPanel: follows the finger on swipe-up.
 *
 * Android back: details (handled by the panel) → zoom out → leave.
 */
export function PhotoViewerScreen({ navigation, route }: Props) {
  const photos = useGalleryStore(s => s.photos);
  const statsCount = useGalleryStore(s => s.stats?.count ?? 0);
  // Stats load separately and can briefly trail the list.
  const total = Math.max(statsCount, photos.length);

  const pagerRef = useRef<PhotoPagerHandle>(null);
  const { initialIndex, missingOnOpen, currentIndex, current, onIndexChange } =
    useViewerPosition(photos, route.params.photoId, pagerRef);

  // The tapped photo vanished before we opened, or nothing is left: leave.
  useEffect(() => {
    if ((missingOnOpen || photos.length === 0) && navigation.canGoBack()) {
      navigation.goBack();
    }
  }, [missingOnOpen, photos.length, navigation]);

  // ---- open: light first frame, then the rest -----------------------------
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const settle = () => setSettled(true);
    const timer = setTimeout(settle, SETTLE_FALLBACK_MS);
    const unsubscribe = navigation.addListener('transitionEnd', settle);
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [navigation]);

  const openProgress = useSharedValue(0);
  useEffect(() => {
    openProgress.value = withTiming(1, {
      duration: OPEN_DURATION_MS,
      easing: openEasing,
    });
  }, [openProgress]);
  const openStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: OPEN_SCALE_FROM + (1 - OPEN_SCALE_FROM) * openProgress.value },
    ],
  }));

  // ---- page size (measured: the window can differ, e.g. split screen) -----
  // Kept exact (never rounded): native paging snaps by the scroll view's own
  // width, so pages must be precisely that wide or snaps drift page by page.
  const [pageSize, setPageSize] = useState(() => {
    const { width, height } = Dimensions.get('window');
    return { width, height };
  });
  const onRootLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    const pixel = 1 / PixelRatio.get();
    setPageSize(size =>
      Math.abs(size.width - width) < pixel &&
      Math.abs(size.height - height) < pixel
        ? size
        : { width, height },
    );
  }, []);

  // ---- zoom ----------------------------------------------------------------
  const [zoomed, setZoomed] = useState(false);
  const zoomReset = useRef<(() => void) | null>(null);
  const registerZoomReset = useCallback((reset: (() => void) | null) => {
    zoomReset.current = reset;
  }, []);
  // A different photo always starts at 1× (this also unlocks paging after a
  // zoomed photo is deleted).
  const currentPhotoId = current?.id;
  useEffect(() => {
    setZoomed(false);
  }, [currentPhotoId]);
  useEffect(() => {
    if (!zoomed) {
      return;
    }
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      zoomReset.current?.();
      return true;
    });
    return () => sub.remove();
  }, [zoomed]);

  // ---- details panel -------------------------------------------------------
  // Progress is driven on the UI thread (by the swipe-up or the panel's own
  // drag); `detailsOpen` is the settled state for touches, a11y and back.
  const detailsProgress = useSharedValue(0);
  const detailsHeight = useSharedValue(0);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const openDetails = useCallback(() => {
    detailsProgress.value = settleTo(true);
    setDetailsOpen(true);
  }, [detailsProgress]);
  const closeDetails = useCallback(() => {
    detailsProgress.value = settleTo(false);
    setDetailsOpen(false);
  }, [detailsProgress]);
  // A swipe-up interrupted by its page unmounting must not leave the panel
  // stuck half-way (that gesture never reports an end).
  const detailsOpenRef = useRef(detailsOpen);
  detailsOpenRef.current = detailsOpen;
  useEffect(() => {
    if (!detailsOpenRef.current) {
      detailsProgress.value = settleTo(false);
    }
  }, [currentPhotoId, detailsProgress]);

  // ---- chrome + actions ----------------------------------------------------
  const [chromeVisible, setChromeVisible] = useState(true);
  const toggleChrome = useCallback(
    () => setChromeVisible(visible => !visible),
    [],
  );
  const goBack = useCallback(() => navigation.goBack(), [navigation]);
  const { requestDelete, sheet: deleteSheet } = useDeletePhotos();
  const deleteCurrent = useCallback(() => {
    if (current) {
      requestDelete([current]);
    }
  }, [current, requestDelete]);

  return (
    <View style={styles.root} onLayout={onRootLayout}>
      {/* Light icons over the black backdrop; hidden in immersive mode. */}
      <SystemBars
        style="light"
        hidden={{ statusBar: !chromeVisible, navigationBar: !chromeVisible }}
      />
      <Animated.View style={[layout.fill, openStyle]}>
        <PhotoPager
          ref={pagerRef}
          photos={photos}
          currentIndex={currentIndex}
          initialIndex={initialIndex}
          preloadPages={settled ? PRELOAD_PAGES : 0}
          pageWidth={pageSize.width}
          pageHeight={pageSize.height}
          scrollEnabled={!zoomed}
          accessibilityHidden={detailsOpen}
          onIndexChange={onIndexChange}
          onTap={toggleChrome}
          onZoomChange={setZoomed}
          registerZoomReset={registerZoomReset}
          detailsProgress={detailsProgress}
          detailsHeight={detailsHeight}
          onDetailsSettled={setDetailsOpen}
        />
      </Animated.View>

      <ViewerChrome
        photo={current}
        position={currentIndex + 1}
        total={total}
        visible={chromeVisible}
        accessibilityHidden={detailsOpen}
        onBack={goBack}
        onDetails={openDetails}
        onDelete={deleteCurrent}
      />

      {settled ? (
        <PhotoDetailsPanel
          photo={current}
          progress={detailsProgress}
          height={detailsHeight}
          open={detailsOpen}
          onRequestClose={closeDetails}
          onDragSettled={setDetailsOpen}
        />
      ) : null}
      {deleteSheet}
    </View>
  );
}

const styles = StyleSheet.create(theme => ({
  root: { flex: 1, backgroundColor: theme.colors.media },
}));

const layout = NativeStyleSheet.create({
  fill: { flex: 1 },
});
