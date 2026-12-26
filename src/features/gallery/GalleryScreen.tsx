import React, { useCallback, useMemo, useRef } from 'react';
import {
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  useWindowDimensions,
  View,
} from 'react-native';
import { useNavigationState } from '@react-navigation/native';
import { FlashList, type ListRenderItem } from '@shopify/flash-list';
import { GestureDetector } from 'react-native-gesture-handler';
import { useSharedValue, withTiming } from 'react-native-reanimated';
import {
  type EdgeInsets,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { StyleSheet } from 'react-native-unistyles';
import { useShallow } from 'zustand/react/shallow';

import type { RootStackScreenProps } from '@/app/navigation/types';
import { usePreload } from '@/app/navigation/usePreload';
import { useTransitionDone } from '@/app/navigation/useTransitionDone';
import { Screen, StatusBarScrim, toast } from '@/components';
import {
  canReadPhotos,
  usePhotoAccess,
} from '@/features/permissions/usePhotoAccess';
import { haptics } from '@/lib/haptics';
import { motion } from '@/theme';

import type { Photo } from './api/mediaLibrary';
import {
  GalleryHeader,
  GalleryTopBar,
  GridEmptyState,
  NoPhotoAccess,
} from './components/GalleryStates';
import {
  GridRefreshControl,
  GridScrollView,
  SelectionSpacer,
} from './components/GridScroll';
import { GRID_GAP, PhotoTile } from './components/PhotoTile';
import { SelectionLayer } from './components/SelectionLayer';
import { useGalleryStore } from './galleryStore';
import { useSelectionStore } from './selectionStore';
import { useDragSelect } from './useDragSelect';
import { useGallerySync } from './useGallerySync';

type Props = RootStackScreenProps<'Gallery'>;

/** Scroll distance after which the status-bar scrim fades in. */
const SCRIM_THRESHOLD = 8;

const keyExtractor = (photo: Photo) => photo.id;

function columnsFor(width: number): number {
  if (width >= 900) {
    return 5;
  }
  return width >= 600 ? 4 : 3;
}

/**
 * The photo grid: storage summary, recycled FlashList grid, pull-to-refresh,
 * tap to view, long-press + drag to select, bulk delete.
 *
 * Data comes from the shared gallery store (kept in sync by useGallerySync);
 * selection lives in its own store, read only by the parts that show it (the
 * tiles, SelectionLayer, GridScroll): this screen must not subscribe to it, or
 * every (de)selection would re-render the whole grid.
 */
export function GalleryScreen({ navigation, route }: Props) {
  usePreload('Settings');
  const transitionDone = useTransitionDone();
  const { access, request, openSettings } = usePhotoAccess();
  useGallerySync(access);
  const readable = access === null || canReadPhotos(access);
  const limited = access === 'limited';

  const { photos, stats, status, error, refreshing } = useGalleryStore(
    useShallow(s => ({
      photos: s.photos,
      stats: s.stats,
      status: s.status,
      error: s.error,
      refreshing: s.refreshing,
    })),
  );
  const loadMore = useGalleryStore(s => s.loadMore);
  const load = useGalleryStore(s => s.load);

  // ---- layout (one inset source for both layout and drag hit-testing) ----
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const gridWidth = width - insets.left - insets.right;
  const columns = columnsFor(gridWidth);
  const cellSize = gridWidth / columns;
  const tileSize = cellSize - GRID_GAP;
  const sizeStyle = useMemo(
    () => ({ width: tileSize, height: tileSize }),
    [tileSize],
  );

  // ---- selection ---------------------------------------------------------
  const { gesture, trackScroll, trackHeaderHeight, justDragged } =
    useDragSelect({
      photos,
      layout: {
        columns,
        cellSize,
        topInset: insets.top,
        leftInset: insets.left,
      },
    });

  // A preloaded screen gets a new navigation object when it is opened. Tiles
  // must not depend on it, or that tap would re-render the whole grid.
  const liveNavigation = useRef(navigation);
  liveNavigation.current = navigation;

  // ---- taps (stable: read selection state at press time) -----------------
  const onTilePress = useCallback(
    (photo: Photo) => {
      if (justDragged()) {
        return;
      }
      const selection = useSelectionStore.getState();
      if (selection.selected.size > 0) {
        haptics.selection();
        selection.toggle(photo);
        return;
      }
      liveNavigation.current.navigate('PhotoViewer', { photoId: photo.id });
    },
    [justDragged],
  );
  const onTileLongPress = useCallback((photo: Photo) => {
    haptics.selection();
    useSelectionStore.getState().toggle(photo);
  }, []);
  const openSettingsScreen = useCallback(
    () => navigation.navigate('Settings'),
    [navigation],
  );
  // Opened from the deck: offer the way back (Android back works too).
  // Not canGoBack(): a preloaded screen renders before it's on the stack.
  const isRoot = useNavigationState(s => s.routes[0]?.key === route.key);
  const goBack = useMemo(
    () => (isRoot ? undefined : () => navigation.goBack()),
    [isRoot, navigation],
  );

  // Independent of selection: the list never re-renders when selection changes.
  const renderItem = useCallback<ListRenderItem<Photo>>(
    ({ item }) => (
      <PhotoTile
        photo={item}
        sizeStyle={sizeStyle}
        onPress={onTilePress}
        onLongPress={onTileLongPress}
      />
    ),
    [sizeStyle, onTilePress, onTileLongPress],
  );

  // ---- scroll ------------------------------------------------------------
  // FlashList's scroll events are the authoritative offset (drag-select
  // hit-testing). The scrim only toggles when crossing the threshold, so this
  // handler does almost no work per event; the fade runs on the UI thread.
  const scrim = useSharedValue(0);
  const scrimShown = useRef(false);
  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const y = event.nativeEvent.contentOffset.y;
      trackScroll(y);
      const show = y > SCRIM_THRESHOLD;
      if (show !== scrimShown.current) {
        scrimShown.current = show;
        scrim.value = withTiming(show ? 1 : 0, {
          duration: motion.duration.fast,
        });
      }
    },
    [scrim, trackScroll],
  );
  // Throttled onScroll can trail the final resting offset after a fling.
  const onScrollEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) =>
      trackScroll(event.nativeEvent.contentOffset.y),
    [trackScroll],
  );
  const onHeaderLayout = useCallback(
    (event: LayoutChangeEvent) =>
      trackHeaderHeight(event.nativeEvent.layout.height),
    [trackHeaderHeight],
  );

  // ---- loading -----------------------------------------------------------
  const onRefresh = useCallback(async () => {
    const failure = await load('refresh');
    if (failure) {
      // The grid keeps what it had; just say the refresh didn't work.
      toast.show(failure.userMessage, 'error');
    }
  }, [load]);
  const retry = useCallback(() => load('initial'), [load]);

  if (access !== null && !readable) {
    return (
      <Screen style={styles.noAccess}>
        <GalleryTopBar onOpenSettings={openSettingsScreen} onBack={goBack} />
        <NoPhotoAccess
          access={access}
          onRequestAccess={request}
          onOpenSystemSettings={openSettings}
        />
      </Screen>
    );
  }

  return (
    <View style={styles.root}>
      <GestureDetector gesture={gesture}>
        <View style={styles.fill}>
          <FlashList
            // FlashList v2 re-lays out in place when numColumns changes
            // (rotation), keeping the scroll offset drag-select relies on.
            data={photos}
            renderItem={renderItem}
            keyExtractor={keyExtractor}
            numColumns={columns}
            ListHeaderComponent={
              <GalleryHeader
                onBack={goBack}
                stats={stats}
                limited={limited}
                onOpenSettings={openSettingsScreen}
                onRequestAccess={request}
                onLayout={onHeaderLayout}
              />
            }
            ListEmptyComponent={
              <GridEmptyState
                status={status}
                error={error}
                limited={limited}
                columns={columns}
                tileSize={tileSize}
                onRetry={retry}
                onRequestAccess={request}
              />
            }
            onEndReached={loadMore}
            onEndReachedThreshold={1.5}
            onScroll={onScroll}
            onMomentumScrollEnd={onScrollEnd}
            onScrollEndDrag={onScrollEnd}
            scrollEventThrottle={16}
            showsVerticalScrollIndicator={false}
            renderScrollComponent={GridScrollView}
            ListFooterComponent={SelectionSpacer}
            // A few rows ahead, so fast flings don't reveal empty rows. Not
            // before the screen is in place: its slide starts only once the
            // first frame is drawn, so that one holds the visible rows only.
            drawDistance={transitionDone ? cellSize * 3 : 0}
            contentContainerStyle={styles.content(insets)}
            refreshControl={
              <GridRefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
              />
            }
          />
        </View>
      </GestureDetector>
      <StatusBarScrim progress={scrim} />
      <SelectionLayer photos={photos} />
    </View>
  );
}

const styles = StyleSheet.create(theme => ({
  root: { flex: 1, backgroundColor: theme.colors.background },
  fill: { flex: 1 },
  // Insets come from the same source the drag hit-test uses.
  content: (insets: EdgeInsets) => ({
    paddingTop: insets.top,
    paddingLeft: insets.left,
    paddingRight: insets.right,
    paddingBottom: insets.bottom + theme.spacing.lg,
  }),
  noAccess: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.sm,
  },
}));
