import React, { memo, useLayoutEffect, useMemo, useRef } from 'react';
import {
  Pressable,
  StyleSheet as NativeStyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { CachedImage, Icon } from '@/components';
import { Check } from '@/components/icons';
import { formatDate } from '@/lib/format';
import { motion } from '@/theme';

import type { Photo } from '../api/mediaLibrary';
import { useIsSelected, useIsSelecting } from '../selectionStore';

export interface PhotoTileProps {
  photo: Photo;
  /** Shared, memoised size style from the grid (avoids per-cell allocations). */
  sizeStyle: ViewStyle;
  onPress: (photo: Photo) => void;
  /** Long press (TalkBack's double-tap-and-hold; touch uses drag-select). */
  onLongPress: (photo: Photo) => void;
}

/**
 * Grid cell. Props are stable across selection changes; selection state is
 * subscribed per tile, so (de)selecting re-renders only the affected tiles,
 * never the list. FlashList recycles cells, so renders must stay cheap.
 *
 * Thumbnails load through FastImage (Glide): decoded at the tile's size, not
 * the 12-50 MP original, and cached on disk, so scrolling back is instant.
 * FastImage is a third-party native view Unistyles can't repaint, so all
 * themed styling lives on the wrapping View.
 *
 * Long-press/drag selection is handled by the grid's pan gesture, not here.
 */
export const PhotoTile = memo(function PhotoTileView({
  photo,
  sizeStyle,
  onPress,
  onLongPress,
}: PhotoTileProps) {
  const selecting = useIsSelecting();
  const selected = useIsSelected(photo.id);
  const source = useMemo(() => ({ uri: photo.uri }), [photo.uri]);

  // Selection animates on the UI thread (smooth even mid-drag). A recycled
  // cell showing a *different* photo snaps instead of animating between two
  // unrelated photos.
  const progress = useSharedValue(selected ? 1 : 0);
  const shownId = useRef(photo.id);
  // Layout effect: a recycled cell must snap before it paints, or it would
  // flash the previous photo's state for a frame.
  useLayoutEffect(() => {
    const target = selected ? 1 : 0;
    if (shownId.current !== photo.id) {
      shownId.current = photo.id;
      progress.value = target;
      return;
    }
    progress.value = withTiming(target, { duration: SELECT_ANIM_MS });
  }, [selected, photo.id, progress]);
  // Press feedback: a quick spring shrink under the finger (UI thread),
  // composed with the selection inset in one transform.
  const press = useSharedValue(1);
  const onPressIn = () => {
    press.value = withSpring(PRESSED_SCALE, motion.spring.press);
  };
  const onPressOut = () => {
    press.value = withSpring(1, motion.spring.press);
  };

  const tileStyle = useAnimatedStyle(() => ({
    opacity: 1 - SELECTED_DIM * progress.value,
    transform: [{ scale: (1 - SELECTED_INSET * progress.value) * press.value }],
  }));

  return (
    <Pressable
      onPress={() => onPress(photo)}
      onLongPress={() => onLongPress(photo)}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      accessibilityRole={selecting ? 'checkbox' : 'imagebutton'}
      accessibilityState={selecting ? { checked: selected } : undefined}
      accessibilityLabel={`Photo from ${formatDate(photo.takenAt)}`}
      accessibilityHint={selecting ? undefined : 'Long press to select'}
      style={styles.cell}
    >
      <Animated.View style={tileStyle}>
        <View style={[styles.frame, sizeStyle]}>
          <CachedImage
            source={source}
            style={fill.image}
            resizeMode={CachedImage.resizeMode.cover}
          />
        </View>
      </Animated.View>
      {selecting ? (
        <View
          style={[styles.check, selected && styles.checkSelected]}
          pointerEvents="none"
        >
          {selected ? (
            <Icon icon={Check} size={14} color="onPrimary" strokeWidth={3} />
          ) : null}
        </View>
      ) : null}
    </Pressable>
  );
});

export const GRID_GAP = 2;
/** Selected tiles inset + dim, like system galleries. */
const SELECTED_INSET = 0.12;
const SELECTED_DIM = 0.28;
const SELECT_ANIM_MS = 80;
/** Tiles are small: a deeper press than buttons' so it's actually visible. */
const PRESSED_SCALE = 0.95;
const CHECK_SIZE = 22;

/** Theme-independent: plain RN styles for the third-party native view. */
const fill = NativeStyleSheet.create({
  image: { width: '100%', height: '100%' },
});

const styles = StyleSheet.create(theme => ({
  cell: { padding: GRID_GAP / 2 },
  frame: {
    overflow: 'hidden',
    borderRadius: theme.radii.xs,
    // Placeholder tint while the thumbnail decodes.
    backgroundColor: theme.colors.skeleton,
  },
  check: {
    position: 'absolute',
    top: GRID_GAP / 2 + 6,
    right: GRID_GAP / 2 + 6,
    width: CHECK_SIZE,
    height: CHECK_SIZE,
    borderRadius: CHECK_SIZE / 2,
    borderWidth: 2,
    borderColor: theme.colors.onMedia,
    backgroundColor: theme.colors.mediaControl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkSelected: {
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.primary,
  },
}));
