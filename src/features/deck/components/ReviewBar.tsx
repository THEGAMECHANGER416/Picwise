import React, { memo, useMemo } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { CachedImage, Icon, Text } from '@/components';
import { ChevronRight } from '@/components/icons';
import { usePressScale } from '@/components/ui/usePressScale';
import type { MarkedPhoto } from '@/features/scan/decisionsStore';
import { formatBytes, formatCount } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { motion } from '@/theme';

export interface ReviewBarProps {
  /** Photos marked for deletion, every month, in the order they were marked. */
  marked: ReadonlyMap<string, MarkedPhoto>;
  bytes: number;
  /** Explain swiping left while nothing is marked (there are cards to swipe). */
  showHint: boolean;
  /** Hidden (keeping its space) when the screen already offers Review. */
  hidden?: boolean;
  onReview: () => void;
}

/** Newest marked photos shown as a small pile. */
const THUMBS = 3;

/**
 * The next step after swiping left: a tray with the photos picked so far,
 * that they are not deleted yet, and a Review button. There at any time,
 * also while the scan runs or is paused. Before the first pick it explains
 * what swiping left does. Always takes the same height, so the cards never
 * resize when it changes.
 */
export const ReviewBar = memo(function ReviewBarView({
  marked,
  bytes,
  showHint,
  hidden = false,
  onReview,
}: ReviewBarProps) {
  return (
    <View style={styles.slot}>
      {hidden ? null : marked.size > 0 ? (
        <Tray marked={marked} bytes={bytes} onReview={onReview} />
      ) : showHint ? (
        <Animated.View
          entering={FadeIn.duration(motion.duration.base)}
          exiting={FadeOut.duration(motion.duration.fast)}
        >
          <Text
            variant="caption"
            color="secondary"
            align="center"
            numberOfLines={2}
            maxFontSizeMultiplier={MAX_FONT_SCALE}
          >
            Swipe left to pick photos to delete.{'\n'}Nothing is deleted until
            you review them.
          </Text>
        </Animated.View>
      ) : null}
    </View>
  );
});

function Tray({
  marked,
  bytes,
  onReview,
}: Pick<ReviewBarProps, 'marked' | 'bytes' | 'onReview'>) {
  const { animatedStyle, onPressIn, onPressOut } = usePressScale();
  // Oldest first, so the newest is drawn on top.
  const recent = useMemo(() => [...marked.values()].slice(-THUMBS), [marked]);
  const count = formatCount(marked.size);
  return (
    <Animated.View
      entering={FadeInDown.duration(motion.duration.slow)}
      exiting={FadeOut.duration(motion.duration.fast)}
    >
      <Animated.View style={animatedStyle}>
        <Pressable
          onPress={() => {
            haptics.light();
            onReview();
          }}
          onPressIn={onPressIn}
          onPressOut={onPressOut}
          accessibilityRole="button"
          accessibilityLabel={`Review ${count} photo${
            marked.size === 1 ? '' : 's'
          } to delete, ${formatBytes(bytes)}. Not deleted yet`}
          style={styles.tray}
        >
          <View style={styles.pile}>
            {recent.map(({ photo }, index) => (
              <CachedImage
                key={photo.id}
                source={{ uri: photo.uri }}
                style={[styles.thumb, index > 0 && styles.overlap]}
                resizeMode={CachedImage.resizeMode.cover}
              />
            ))}
          </View>
          <View style={styles.text}>
            <Text
              variant="bodyStrong"
              numberOfLines={1}
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              tabular
            >
              {`${count} to delete`}
            </Text>
            <Text
              variant="caption"
              color="secondary"
              numberOfLines={1}
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              tabular
            >
              {`Not deleted yet · ${formatBytes(bytes)}`}
            </Text>
          </View>
          <View style={styles.action}>
            <Text
              variant="button"
              color="onPrimary"
              maxFontSizeMultiplier={MAX_FONT_SCALE}
            >
              Review
            </Text>
            <Icon
              icon={ChevronRight}
              size={16}
              color="onPrimary"
              strokeWidth={2.5}
            />
          </View>
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
}

const HEIGHT = 64;
/** The height is fixed: larger text would be cut off. */
const MAX_FONT_SCALE = 1.3;
const THUMB = 38;

const styles = StyleSheet.create(theme => ({
  slot: {
    height: HEIGHT,
    justifyContent: 'center',
    marginHorizontal: theme.spacing.lg,
    marginBottom: theme.spacing.md,
  },
  tray: {
    height: HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.radii.lg,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.borderStrong,
    boxShadow: theme.shadows.raised,
  },
  pile: { flexDirection: 'row' },
  thumb: {
    width: THUMB,
    height: THUMB,
    borderRadius: theme.radii.xs,
    borderWidth: 2,
    borderColor: theme.colors.surface,
    backgroundColor: theme.colors.skeleton,
  },
  overlap: { marginLeft: -(THUMB - 10) },
  text: { flex: 1, gap: theme.spacing.xxs },
  action: {
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xxs,
    paddingLeft: theme.spacing.md,
    paddingRight: theme.spacing.sm,
    borderRadius: theme.radii.md,
    backgroundColor: theme.colors.primary,
  },
}));
