import React, { memo } from 'react';
import { View } from 'react-native';
import Animated, {
  interpolate,
  type SharedValue,
  useAnimatedStyle,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { StyleSheet } from 'react-native-unistyles';

import { CachedImage, Icon, Text } from '@/components';
import { Check, X } from '@/components/icons';
import { withAlpha } from '@/lib/color';
import { formatBytes, formatDate } from '@/lib/format';

import type { DeckCard } from '../deckModel';
import {
  type CardMotion,
  clamp,
  COMMIT_FRACTION,
  layoutAt,
  MAX_ROTATION,
  stackSlot,
  type SwipeDirection,
} from '../swipeMotion';

export interface SwipeCardProps {
  card: DeckCard;
  /** This card's motion (lent by the stack for as long as it is shown). */
  motion: CardMotion;
  /** Every card's motion: the ones above this card lift it. */
  pool: readonly CardMotion[];
  /** Ids of the shown cards, top first (flying-out ones included). */
  order: SharedValue<string[]>;
  width: number;
  height: number;
  /** The deck's top card (for accessibility). */
  isTop: boolean;
  onAccessibilitySwipe: (direction: SwipeDirection) => void;
}

/**
 * One photo card, drawn only: the stack's gesture moves it (CardStack). It
 * tilts with the drag, glows green (keep, right) or red (delete, left) and
 * shows a stamp as it nears the commit distance, and rises into place as
 * the cards above it leave.
 *
 * All motion is on the UI thread; nothing re-renders while swiping.
 */
export const SwipeCard = memo(function SwipeCardView({
  card,
  motion,
  pool,
  order,
  width,
  height,
  isTop,
  onAccessibilitySwipe,
}: SwipeCardProps) {
  const id = card.photo.id;
  const threshold = width * COMMIT_FRACTION;
  const { x, y, returning } = motion;

  const cardStyle = useAnimatedStyle(() => {
    const layout = layoutAt(stackSlot(pool, order.value, id, threshold));
    return {
      opacity: layout.opacity,
      transform: [
        { translateX: x.value },
        { translateY: y.value + layout.translateY },
        { rotate: `${clamp(x.value / width, -1.5, 1.5) * MAX_ROTATION}deg` },
        { scale: layout.scale },
      ],
    };
  });

  const keepStyle = useAnimatedStyle(() => ({
    opacity: returning.value ? 0 : clamp(x.value / threshold, 0, 1),
  }));
  const deleteStyle = useAnimatedStyle(() => ({
    opacity: returning.value ? 0 : clamp(-x.value / threshold, 0, 1),
  }));
  const keepStampStyle = useAnimatedStyle(() => {
    const t = returning.value ? 0 : clamp(x.value / threshold, 0, 1);
    return {
      opacity: t,
      transform: [
        { rotate: '-12deg' },
        { scale: interpolate(t, [0, 1], [0.8, 1]) },
      ],
    };
  });
  const deleteStampStyle = useAnimatedStyle(() => {
    const t = returning.value ? 0 : clamp(-x.value / threshold, 0, 1);
    return {
      opacity: t,
      transform: [
        { rotate: '12deg' },
        { scale: interpolate(t, [0, 1], [0.8, 1]) },
      ],
    };
  });

  const size = { width, height };
  return (
    <Animated.View
      style={[styles.card, size, cardStyle]}
      pointerEvents="none"
      accessible={isTop}
      importantForAccessibility={isTop ? 'yes' : 'no-hide-descendants'}
      accessibilityRole="image"
      accessibilityLabel={`${
        card.reasons.join(', ') || 'Possible clutter'
      }. ${formatDate(card.photo.takenAt)}`}
      accessibilityHint="Swipe left to delete, right to keep. Hold to see the whole photo."
      accessibilityActions={ACCESSIBILITY_ACTIONS}
      onAccessibilityAction={event => {
        if (isTop) {
          onAccessibilitySwipe(
            event.nativeEvent.actionName === 'keep' ? 'right' : 'left',
          );
        }
      }}
    >
      {/* Glows sit behind the photo: their shadow spills around the card. */}
      <Animated.View style={[styles.fill, styles.keepGlow, keepStyle]} />
      <Animated.View style={[styles.fill, styles.deleteGlow, deleteStyle]} />
      <View style={styles.photoFrame}>
        <CachedImage
          source={{ uri: card.photo.uri }}
          style={styles.fill}
          resizeMode={CachedImage.resizeMode.cover}
        />
        <CardScrim />
        <CardInfo card={card} />
        <Animated.View style={[styles.stamp, styles.keepStamp, keepStampStyle]}>
          <Icon icon={Check} size={18} color="onMedia" strokeWidth={3} />
          <Text variant="heading" color="onMedia">
            KEEP
          </Text>
        </Animated.View>
        <Animated.View
          style={[styles.stamp, styles.deleteStamp, deleteStampStyle]}
        >
          <Icon icon={X} size={18} color="onMedia" strokeWidth={3} />
          <Text variant="heading" color="onMedia">
            DELETE
          </Text>
        </Animated.View>
      </View>
      <Animated.View style={[styles.fill, styles.keepBorder, keepStyle]} />
      <Animated.View style={[styles.fill, styles.deleteBorder, deleteStyle]} />
    </Animated.View>
  );
});

/** Darkens the bottom so the details read on any photo. */
function CardScrim() {
  return (
    <View style={styles.scrim} pointerEvents="none">
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="cardScrim" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#000000" stopOpacity="0" />
            <Stop offset="1" stopColor="#000000" stopOpacity="0.72" />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#cardScrim)" />
      </Svg>
    </View>
  );
}

function CardInfo({ card }: { card: DeckCard }) {
  return (
    <View style={styles.info} pointerEvents="none">
      {card.reasons.length > 0 ? (
        <View style={styles.reasons}>
          {card.reasons.map(reason => (
            <View key={reason} style={styles.reason}>
              <Text variant="label" color="onMedia">
                {reason}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      <Text variant="caption" color="onMedia" style={styles.meta}>
        {formatDate(card.photo.takenAt)} · {formatBytes(card.photo.sizeBytes)}
      </Text>
    </View>
  );
}

const ACCESSIBILITY_ACTIONS = [
  { name: 'keep', label: 'Keep' },
  { name: 'delete', label: 'Mark for deletion' },
];

export const CARD_RADIUS = 28;

const styles = StyleSheet.create(theme => ({
  card: {
    position: 'absolute',
    borderRadius: CARD_RADIUS,
    // Scaled from the bottom edge, so the cards behind peek out below the
    // top one; the top card also tilts around a pivot near the bottom.
    transformOrigin: 'bottom',
  },
  fill: { ...StyleSheet.absoluteFillObject, borderRadius: CARD_RADIUS },
  photoFrame: {
    flex: 1,
    borderRadius: CARD_RADIUS,
    overflow: 'hidden',
    backgroundColor: theme.colors.surfaceMuted,
    boxShadow: theme.shadows.raised,
  },
  keepGlow: {
    backgroundColor: theme.colors.success,
    boxShadow: `0px 0px 36px 6px ${withAlpha(theme.colors.success, 0.75)}`,
  },
  deleteGlow: {
    backgroundColor: theme.colors.danger,
    boxShadow: `0px 0px 36px 6px ${withAlpha(theme.colors.danger, 0.75)}`,
  },
  keepBorder: { borderWidth: 2.5, borderColor: theme.colors.success },
  deleteBorder: { borderWidth: 2.5, borderColor: theme.colors.danger },
  scrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '45%',
  },
  info: {
    position: 'absolute',
    left: theme.spacing.lg,
    right: theme.spacing.lg,
    bottom: theme.spacing.lg,
    gap: theme.spacing.sm,
  },
  reasons: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.xs },
  reason: {
    paddingHorizontal: theme.spacing.sm + theme.spacing.xxs,
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.radii.full,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  meta: { opacity: 0.85 },
  stamp: {
    position: 'absolute',
    top: theme.spacing.xxl,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xs + theme.spacing.xxs,
    borderRadius: theme.radii.sm,
    borderWidth: 2,
    borderColor: theme.colors.onMedia,
  },
  keepStamp: { left: theme.spacing.xl, backgroundColor: theme.colors.success },
  deleteStamp: {
    right: theme.spacing.xl,
    backgroundColor: theme.colors.danger,
  },
}));
