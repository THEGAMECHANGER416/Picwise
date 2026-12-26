import React, { memo } from 'react';
import { View } from 'react-native';
import Animated, {
  interpolate,
  type SharedValue,
  useAnimatedStyle,
} from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { Icon, Text } from '@/components';
import { withAlpha } from '@/lib/color';

import { kindOf } from '../cards/cardKinds';
import type { DeckCard } from '../cards/deckCard';
import {
  type SwipeSide,
  type SwipeSides,
  swipeSides,
  TONE_COLORS,
} from '../cards/swipeSides';
import {
  CARD_RADIUS,
  type CardMotion,
  clamp,
  COMMIT_FRACTION,
  layoutAt,
  MAX_ROTATION,
  stackSlot,
  type SwipeDirection,
  type SwipeTone,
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
 * One card of any kind, drawn only: the stack's gesture moves it
 * (CardStack). It tilts with the drag, glows in the colour of the side it
 * heads to, shows that side's stamp as it nears the commit distance, and
 * rises into place as the cards above it leave.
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
  const { id } = card;
  const { Face, accessibility } = kindOf(card);
  const { left, right } = swipeSides(card);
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

  const leftStyle = useAnimatedStyle(() => ({
    opacity: returning.value ? 0 : clamp(-x.value / threshold, 0, 1),
  }));
  const rightStyle = useAnimatedStyle(() => ({
    opacity: returning.value ? 0 : clamp(x.value / threshold, 0, 1),
  }));

  const size = { width, height };
  return (
    <Animated.View
      style={[styles.card, size, cardStyle]}
      pointerEvents="none"
      accessible={isTop}
      importantForAccessibility={isTop ? 'yes' : 'no-hide-descendants'}
      accessibilityRole={accessibility.role}
      accessibilityLabel={accessibility.label(card)}
      accessibilityHint={accessibility.hint(card)}
      accessibilityActions={accessibilityActions({ left, right })}
      onAccessibilityAction={event => {
        if (isTop) {
          onAccessibilitySwipe(
            event.nativeEvent.actionName === 'right' ? 'right' : 'left',
          );
        }
      }}
    >
      {/* Glows sit behind the card: their shadow spills around it. */}
      <Edge part="glow" tone={left.tone} style={leftStyle} />
      <Edge part="glow" tone={right.tone} style={rightStyle} />
      <View style={styles.face}>
        <Face card={card} height={height} />
        <Stamp
          side={left}
          direction="left"
          motion={motion}
          threshold={threshold}
        />
        <Stamp
          side={right}
          direction="right"
          motion={motion}
          threshold={threshold}
        />
      </View>
      <Edge part="outline" tone={left.tone} style={leftStyle} />
      <Edge part="outline" tone={right.tone} style={rightStyle} />
    </Animated.View>
  );
});

/** Swiping as named actions; one is enough when both sides do the same. */
function accessibilityActions({ left, right }: SwipeSides) {
  const actions = [{ name: 'left', label: left.label }];
  if (right.action !== left.action) {
    actions.push({ name: 'right', label: right.label });
  }
  return actions;
}

/** The coloured light around the card, or the line on its edge. */
function Edge({
  part,
  tone,
  style,
}: {
  part: 'glow' | 'outline';
  tone: SwipeTone;
  style: ReturnType<typeof useAnimatedStyle>;
}) {
  const styled = styles.useVariants({ tone });
  return (
    <Animated.View
      style={[
        styles.fill,
        part === 'glow' ? styled.glow : styled.outline,
        style,
      ]}
    />
  );
}

/** On the side the card is leaving behind, which stays on screen longest. */
function Stamp({
  side,
  direction,
  motion: { x, returning },
  threshold,
}: {
  side: SwipeSide;
  direction: SwipeDirection;
  motion: CardMotion;
  threshold: number;
}) {
  const styled = styles.useVariants({ tone: side.tone, direction });
  const sign = direction === 'left' ? -1 : 1;
  const animatedStyle = useAnimatedStyle(() => {
    const t = returning.value ? 0 : clamp((sign * x.value) / threshold, 0, 1);
    return {
      opacity: t,
      transform: [
        { rotate: `${sign * -12}deg` },
        { scale: interpolate(t, [0, 1], [0.8, 1]) },
      ],
    };
  });
  const { ink } = TONE_COLORS[side.tone];
  return (
    <Animated.View style={[styled.stamp, animatedStyle]}>
      <Icon icon={side.icon} size={18} color={ink} strokeWidth={3} />
      <Text variant="heading" color={ink}>
        {side.stamp}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create(theme => {
  const glow = (color: string) => ({
    backgroundColor: color,
    boxShadow: `0px 0px 36px 6px ${withAlpha(color, 0.75)}`,
  });
  const { danger, success, primary } = theme.colors;
  return {
    card: {
      position: 'absolute',
      borderRadius: CARD_RADIUS,
      // Scaled from the bottom edge, so the cards behind peek out below the
      // top one; the top card also tilts around a pivot near the bottom.
      transformOrigin: 'bottom',
    },
    fill: { ...StyleSheet.absoluteFillObject, borderRadius: CARD_RADIUS },
    face: {
      flex: 1,
      borderRadius: CARD_RADIUS,
      overflow: 'hidden',
      backgroundColor: theme.colors.surfaceMuted,
      boxShadow: theme.shadows.raised,
    },
    glow: {
      variants: {
        tone: {
          danger: glow(danger),
          success: glow(success),
          brand: glow(primary),
        },
      },
    },
    outline: {
      borderWidth: 2.5,
      variants: {
        tone: {
          danger: { borderColor: danger },
          success: { borderColor: success },
          brand: { borderColor: primary },
        },
      },
    },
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
      variants: {
        tone: {
          danger: { backgroundColor: danger },
          success: { backgroundColor: success },
          brand: { backgroundColor: primary },
        },
        direction: {
          left: { right: theme.spacing.xl },
          right: { left: theme.spacing.xl },
        },
      },
    },
  };
});
