import React, { memo } from 'react';
import { Pressable, View } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedStyle,
} from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { Icon } from '@/components';
import { type LucideIcon, Undo2 } from '@/components/icons';
import { usePressScale } from '@/components/ui/usePressScale';
import { withAlpha } from '@/lib/color';
import type { ColorTokens } from '@/theme';

import { type SwipeSides, TONE_COLORS } from '../cards/swipeSides';
import {
  clamp,
  type SwipeDirection,
  type SwipeTone,
  type SwipeValues,
} from '../swipeMotion';

export interface DeckActionBarProps {
  values: SwipeValues;
  /** What the top card's sides do. */
  sides: SwipeSides;
  canUndo: boolean;
  disabled: boolean;
  onSwipe: (direction: SwipeDirection) => void;
  onUndo: () => void;
}

/**
 * Left · Undo · Right (Delete and Keep on a photo). The button on the side the card is heading to grows
 * and glows with the drag, so the buttons read as the same gesture.
 */
export const DeckActionBar = memo(function DeckActionBarView({
  values,
  sides,
  canUndo,
  disabled,
  onSwipe,
  onUndo,
}: DeckActionBarProps) {
  return (
    <View style={styles.bar}>
      <RoundButton
        icon={sides.left.icon}
        tone={sides.left.tone}
        label={sides.left.label}
        size="lg"
        swipe={{ direction: 'left', values }}
        disabled={disabled}
        onPress={() => onSwipe('left')}
      />
      <RoundButton
        icon={Undo2}
        tone="neutral"
        label="Undo"
        size="sm"
        disabled={!canUndo}
        onPress={onUndo}
      />
      <RoundButton
        icon={sides.right.icon}
        tone={sides.right.tone}
        label={sides.right.label}
        size="lg"
        swipe={{ direction: 'right', values }}
        disabled={disabled}
        onPress={() => onSwipe('right')}
      />
    </View>
  );
});

type Tone = SwipeTone | 'neutral';

const ICON_COLOR: Record<Tone, keyof ColorTokens> = {
  danger: TONE_COLORS.danger.text,
  success: TONE_COLORS.success.text,
  brand: TONE_COLORS.brand.text,
  neutral: 'textSecondary',
};

function RoundButton({
  icon,
  tone,
  label,
  size,
  swipe,
  disabled,
  onPress,
}: {
  icon: LucideIcon;
  tone: Tone;
  label: string;
  size: 'lg' | 'sm';
  /** The side whose drag makes it grow and glow. */
  swipe?: { direction: SwipeDirection; values: SwipeValues };
  disabled: boolean;
  onPress: () => void;
}) {
  const styled = styles.useVariants({ tone, size });
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(0.88);

  const glow = swipe?.values.glow;
  const tones = swipe?.values.tones;
  const direction = swipe?.direction ?? 'left';
  const sign = direction === 'left' ? -1 : 1;
  const glowStyle = useAnimatedStyle(() => {
    // The last card's glow may still fade when this side has a new colour.
    const mine = tones?.value[direction] === tone;
    const t = glow && mine ? clamp(glow.value * sign, 0, 1) : 0;
    return {
      opacity: t,
      transform: [{ scale: interpolate(t, [0, 1], [0.9, 1.12]) }],
    };
  });
  const growStyle = useAnimatedStyle(() => {
    const t = glow ? clamp(glow.value * sign, 0, 1) : 0;
    return { transform: [{ scale: interpolate(t, [0, 1], [1, 1.1]) }] };
  });

  return (
    <Animated.View style={[growStyle, disabled && styles.disabled]}>
      <Animated.View style={animatedStyle}>
        {glow ? (
          <Animated.View
            style={[styled.button, styled.glow, glowStyle]}
            pointerEvents="none"
          />
        ) : null}
        <Pressable
          onPress={onPress}
          onPressIn={onPressIn}
          onPressOut={onPressOut}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ disabled }}
          style={styled.button}
        >
          <Icon
            icon={icon}
            size={size === 'lg' ? 30 : 20}
            color={ICON_COLOR[tone]}
            strokeWidth={size === 'lg' ? 3 : 2.25}
          />
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create(theme => ({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.xxl,
  },
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: theme.radii.full,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    boxShadow: theme.shadows.raised,
    variants: {
      size: {
        lg: { width: 68, height: 68 },
        sm: { width: 48, height: 48 },
      },
      tone: {
        danger: {},
        success: {},
        brand: {},
        neutral: {},
      },
    },
  },
  glow: {
    position: 'absolute',
    variants: {
      tone: {
        danger: {
          borderColor: theme.colors.danger,
          boxShadow: `0px 0px 24px 4px ${withAlpha(theme.colors.danger, 0.6)}`,
        },
        success: {
          borderColor: theme.colors.success,
          boxShadow: `0px 0px 24px 4px ${withAlpha(theme.colors.success, 0.6)}`,
        },
        brand: {
          borderColor: theme.colors.primary,
          boxShadow: `0px 0px 24px 4px ${withAlpha(theme.colors.primary, 0.6)}`,
        },
        neutral: {},
      },
    },
  },
  disabled: { opacity: 0.4 },
}));
