import React, { useCallback, useMemo, useRef } from 'react';
import {
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  RefreshControl,
  useWindowDimensions,
  View,
} from 'react-native';
import { useNavigationState } from '@react-navigation/native';
import { FlashList, type ListRenderItem } from '@shopify/flash-list';
import {
  GestureDetector,
  ScrollView as GestureScrollView,
} from 'react-native-gesture-handler';
import { useSharedValue, withTiming } from 'react-native-reanimated';
import {
  type EdgeInsets,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { StyleSheet, withUnistyles } from 'react-native-unistyles';
import { useShallow } from 'zustand/react/shallow';

import type { RootStackScreenProps } from '@/app/navigation/types';
import { usePreload } from '@/app/navigation/usePreload';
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
import { GRID_GAP, PhotoTile } from './components/PhotoTile';
import {
  SelectionActionBar,
  SelectionHeader,
} from './components/SelectionBars';
import { useGalleryStore } from './galleryStore';
import { useSelectionStore } from './selectionStore';
import { useDeletePhotos } from './useDeletePhotos';
import { useDragSelect } from './useDragSelect';
import { useGallerySync } from './useGallerySync';
import { useSelectionLifecycle } from './useSelectionLifecycle';

type Props = RootStackScreenProps<'Gallery'>;

/** Themed pull-to-refresh, offset below the status bar (edge-to-edge). */
const ThemedRefreshControl = withUnistyles(RefreshControl, (theme, rt) => ({
  colors: [theme.colors.primary],
  progressBackgroundColor: theme.colors.surface,
  progressViewOffset: rt.insets.top,
}));

/** Scroll distance after which the status-bar scrim fades in. */
const SCRIM_THRESHOLD = 8;
/** Room for the selection action bar so the last row isn't hidden under it. */
const ACTION_BAR_SPACE = 88;

const keyExtractor = (photo: Photo) => photo.id;
const clearSelection = () => useSelectionStore.getState().clear();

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
 * selection lives in its own store so tiles re-render individually.
 */
export function GalleryScreen({ navigation, route }: Props) {
  usePreload('Settings');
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
  const selecting = useSelectionLifecycle(photos, readable);
  const { requestDelete, sheet } = useDeletePhotos({
    onDeleted: clearSelection,
  });
  const { gesture, dragging, trackScroll, trackHeaderHeight, justDragged } =
    useDragSelect({
      photos,
      layout: {
        columns,
        cellSize,
        topInset: insets.top,
        leftInset: insets.left,
      },
    });
  const deleteSelected = useCallback(
    () => requestDelete(useSelectionStore.getState().selectedPhotos()),
    [requestDelete],
  );
  const selectAll = useCallback(
    () => useSelectionStore.getState().selectAll(photos),
    [photos],
  );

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
      navigation.navigate('PhotoViewer', { photoId: photo.id });
    },
    [navigation, justDragged],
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
            scrollEnabled={!dragging}
            showsVerticalScrollIndicator={false}
            // Gesture Handler's ScrollView lets the drag-select pan cancel
            // scrolling cleanly (a plain RN ScrollView would fight it).
            renderScrollComponent={GestureScrollView}
            // Render a few rows ahead so fast flings don't reveal empty rows.
            drawDistance={cellSize * 3}
            contentContainerStyle={styles.content(selecting, insets)}
            refreshControl={
              <ThemedRefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                enabled={!selecting}
              />
            }
          />
        </View>
      </GestureDetector>
      <StatusBarScrim progress={scrim} />
      {selecting ? (
        <>
          <SelectionHeader
            available={photos.length}
            onClose={clearSelection}
            onSelectAll={selectAll}
          />
          <SelectionActionBar onDelete={deleteSelected} />
        </>
      ) : null}
      {sheet}
    </View>
  );
}

const styles = StyleSheet.create(theme => ({
  root: { flex: 1, backgroundColor: theme.colors.background },
  fill: { flex: 1 },
  // Insets come from the same source the drag hit-test uses.
  content: (selecting: boolean, insets: EdgeInsets) => ({
    paddingTop: insets.top,
    paddingLeft: insets.left,
    paddingRight: insets.right,
    paddingBottom:
      insets.bottom + (selecting ? ACTION_BAR_SPACE : theme.spacing.lg),
  }),
  noAccess: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.sm,
  },
}));
