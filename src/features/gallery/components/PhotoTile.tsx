import React, { memo } from 'react';
import {
  Pressable,
  StyleSheet as NativeStyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
import Animated, { css } from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { CachedImage, Icon } from '@/components';
import { Check } from '@/components/icons';
import { formatDate } from '@/lib/format';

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
 * Grid cell. Props are stable across selection changes; a tile subscribes only
 * to its own flag, so (de)selecting re-renders that tile, never the list or the
 * others. Entering selection mode only adds the check circles (SelectionCheck).
 * FlashList recycles cells, so renders must stay cheap.
 *
 * Thumbnails load through FastImage (Glide): decoded at the tile's size, not
 * the 12-50 MP original, and cached on disk, so scrolling back is instant.
 * FastImage is a third-party native view Unistyles can't repaint, so all
 * themed styling lives on the wrapping View.
 *
 * The press and select effects are style transitions, not shared values: those
 * would have to be shut down one by one for every tile when the gallery closes,
 * which held up its exit animation by about 200 ms (debug build).
 *
 * Long-press/drag selection is handled by the grid's pan gesture, not here.
 */
export const PhotoTile = memo(function PhotoTileView({
  photo,
  sizeStyle,
  onPress,
  onLongPress,
}: PhotoTileProps) {
  const selected = useIsSelected(photo.id);

  return (
    <Pressable
      onPress={() => onPress(photo)}
      onLongPress={() => onLongPress(photo)}
      accessibilityRole="imagebutton"
      accessibilityState={{ selected }}
      accessibilityLabel={`Photo from ${formatDate(photo.takenAt)}`}
      accessibilityHint="Long press to select"
      style={styles.cell}
    >
      {({ pressed }) => (
        <>
          <Animated.View
            style={[motionStyles.tile, tileState(selected, pressed)]}
          >
            <View style={[styles.frame, sizeStyle]}>
              <TileImage uri={photo.uri} />
            </View>
          </Animated.View>
          <SelectionCheck selected={selected} />
        </>
      )}
    </Pressable>
  );
});

/** Apart from the tile, so selecting never touches the photo itself. */
const TileImage = memo(function TileImageView({ uri }: { uri: string }) {
  return (
    <CachedImage
      source={{ uri }}
      style={fill.image}
      resizeMode={CachedImage.resizeMode.cover}
    />
  );
});

/** The check circle, only there in selection mode. */
const SelectionCheck = memo(function SelectionCheckView({
  selected,
}: {
  selected: boolean;
}) {
  if (!useIsSelecting()) {
    return null;
  }
  return (
    <View
      style={[styles.check, selected && styles.checkSelected]}
      pointerEvents="none"
    >
      {selected ? (
        <Icon icon={Check} size={14} color="onPrimary" strokeWidth={3} />
      ) : null}
    </View>
  );
});

export const GRID_GAP = 2;
const CHECK_SIZE = 22;

/** Selected tiles inset + dim, like system galleries. */
const SELECTED_SCALE = 0.88;
/** Tiles are small: a deeper press than buttons' so it's actually visible. */
const PRESSED_SCALE = 0.95;

const motionStyles = css.create({
  tile: {
    transitionProperty: ['opacity', 'transform'],
    transitionDuration: 80,
  },
  idle: { opacity: 1, transform: [{ scale: 1 }] },
  pressed: { opacity: 1, transform: [{ scale: PRESSED_SCALE }] },
  selected: { opacity: 0.72, transform: [{ scale: SELECTED_SCALE }] },
  selectedPressed: {
    opacity: 0.72,
    transform: [{ scale: SELECTED_SCALE * PRESSED_SCALE }],
  },
});

function tileState(selected: boolean, pressed: boolean) {
  if (selected) {
    return pressed ? motionStyles.selectedPressed : motionStyles.selected;
  }
  return pressed ? motionStyles.pressed : motionStyles.idle;
}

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
