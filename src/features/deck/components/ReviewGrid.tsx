import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { FlashList, type ListRenderItem } from '@shopify/flash-list';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';
import { scheduleOnRN } from 'react-native-worklets';

import { CachedImage } from '@/components';
import type { MarkedPhoto } from '@/features/scan/decisionsStore';
import { formatBytes, formatDate } from '@/lib/format';
import { motion } from '@/theme';

export interface ReviewGridProps {
  marked: readonly MarkedPhoto[];
  /** False while the screen slides in: placeholders only (useTransitionDone). */
  ready: boolean;
  onPressPhoto: (entry: MarkedPhoto) => void;
}

const GAP = 3;
/** Shows the grid anyway if it never reports its first layout. */
export const REVEAL_FALLBACK_MS = 1_500;
const keyExtractor = (entry: MarkedPhoto) => entry.photo.id;

function columnsFor(width: number): number {
  return width >= 600 ? 5 : 3;
}

/**
 * The photos marked for deletion. Placeholder tiles first, in the exact
 * places of the photos; the grid is mounted once `ready`, drawn while still
 * invisible, then faded in over them, so nothing jumps or pops.
 */
export function ReviewGrid({ marked, ready, onPressPhoto }: ReviewGridProps) {
  const { width, height } = useWindowDimensions();
  const columns = columnsFor(width);
  const tile = width / columns;
  const tileStyle = useMemo(() => ({ width: tile, height: tile }), [tile]);

  const [revealed, setRevealed] = useState(false);
  const opacity = useSharedValue(0);
  const fade = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const revealing = useRef(false);
  const reveal = useCallback(() => {
    if (revealing.current) {
      return;
    }
    revealing.current = true;
    // Two frames: the first, heavy draw of the grid happens at opacity 0 and
    // doesn't eat into the fade.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        opacity.value = withTiming(
          1,
          { duration: motion.duration.slow },
          () => {
            scheduleOnRN(setRevealed, true);
          },
        );
      }),
    );
  }, [opacity]);
  // Until it is revealed the grid takes no taps: never leave it that way.
  useEffect(() => {
    if (!ready) {
      return;
    }
    const timer = setTimeout(reveal, REVEAL_FALLBACK_MS);
    return () => clearTimeout(timer);
  }, [ready, reveal]);

  const renderItem = useCallback<ListRenderItem<MarkedPhoto>>(
    ({ item }) => (
      <ReviewTile entry={item} sizeStyle={tileStyle} onPress={onPressPhoto} />
    ),
    [tileStyle, onPressPhoto],
  );

  return (
    <View style={styles.root}>
      {revealed ? null : (
        <Placeholders
          count={Math.min(marked.length, Math.ceil(height / tile) * columns)}
          columns={columns}
          sizeStyle={tileStyle}
        />
      )}
      {ready ? (
        <Animated.View
          style={[styles.grid, fade]}
          // No taps on photos that can't be seen yet: a tap unmarks.
          pointerEvents={revealed ? 'auto' : 'none'}
        >
          <FlashList
            data={marked}
            renderItem={renderItem}
            keyExtractor={keyExtractor}
            numColumns={columns}
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
            onLoad={reveal}
          />
        </Animated.View>
      ) : null}
    </View>
  );
}

interface TileSize {
  width: number;
  height: number;
}

/** Plain views only: they are drawn in the first frame of the transition. */
const Placeholders = memo(function PlaceholdersView({
  count,
  columns,
  sizeStyle,
}: {
  count: number;
  columns: number;
  sizeStyle: TileSize;
}) {
  const rows = Math.ceil(count / columns);
  return (
    <View
      style={styles.placeholders}
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
    >
      {Array.from({ length: rows }, (_, row) => (
        <View key={row} style={styles.row}>
          {Array.from(
            { length: Math.min(columns, count - row * columns) },
            (__, column) => (
              <View key={column} style={[styles.tile, sizeStyle]}>
                <View style={styles.image} />
              </View>
            ),
          )}
        </View>
      ))}
    </View>
  );
});

/** Only the photo: every one here is marked, as the Delete button says. */
const ReviewTile = memo(function ReviewTileView({
  entry,
  sizeStyle,
  onPress,
}: {
  entry: MarkedPhoto;
  sizeStyle: TileSize;
  onPress: (entry: MarkedPhoto) => void;
}) {
  return (
    <Pressable
      onPress={() => onPress(entry)}
      accessibilityRole="button"
      accessibilityLabel={`Photo from ${formatDate(
        entry.photo.takenAt,
      )}, ${formatBytes(entry.photo.sizeBytes)}. Keep it`}
      style={({ pressed }) => [
        styles.tile,
        sizeStyle,
        pressed && styles.pressed,
      ]}
    >
      <CachedImage
        source={{ uri: entry.photo.uri }}
        style={styles.image}
        resizeMode={CachedImage.resizeMode.cover}
      />
    </Pressable>
  );
});

const styles = StyleSheet.create(theme => ({
  root: { flex: 1, overflow: 'hidden' },
  grid: { flex: 1 },
  content: { paddingBottom: theme.spacing.lg },
  placeholders: { ...StyleSheet.absoluteFillObject },
  row: { flexDirection: 'row' },
  tile: { padding: GAP / 2 },
  pressed: { opacity: 0.6 },
  image: { flex: 1, backgroundColor: theme.colors.skeleton },
}));
