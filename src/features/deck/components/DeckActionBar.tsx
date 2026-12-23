import React, { memo } from 'react';
import { Pressable, View } from 'react-native';
import Animated, {
  interpolate,
  type SharedValue,
  useAnimatedStyle,
} from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { Icon } from '@/components';
import { Check, type LucideIcon, Undo2, X } from '@/components/icons';
import { usePressScale } from '@/components/ui/usePressScale';
import { withAlpha } from '@/lib/color';
import type { ColorTokens } from '@/theme';

import { clamp, type SwipeValues } from '../swipeMotion';

export interface DeckActionBarProps {
  values: SwipeValues;
  canUndo: boolean;
  disabled: boolean;
  onDelete: () => void;
  onKeep: () => void;
  onUndo: () => void;
}

/**
 * Delete · Undo · Keep. The button on the side the card is heading to grows
 * and glows with the drag, so the buttons read as the same gesture.
 */
export const DeckActionBar = memo(function DeckActionBarView({
  values,
  canUndo,
  disabled,
  onDelete,
  onKeep,
  onUndo,
}: DeckActionBarProps) {
  return (
    <View style={styles.bar}>
      <RoundButton
        icon={X}
        tone="delete"
        label="Delete"
        size="lg"
        glow={values.glow}
        sign={-1}
        disabled={disabled}
        onPress={onDelete}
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
        icon={Check}
        tone="keep"
        label="Keep"
        size="lg"
        glow={values.glow}
        sign={1}
        disabled={disabled}
        onPress={onKeep}
      />
    </View>
  );
});

type Tone = 'delete' | 'keep' | 'neutral';

const ICON_COLOR: Record<Tone, keyof ColorTokens> = {
  delete: 'dangerText',
  keep: 'success',
  neutral: 'textSecondary',
};

function RoundButton({
  icon,
  tone,
  label,
  size,
  glow,
  sign = 1,
  disabled,
  onPress,
}: {
  icon: LucideIcon;
  tone: Tone;
  label: string;
  size: 'lg' | 'sm';
  glow?: SharedValue<number>;
  sign?: 1 | -1;
  disabled: boolean;
  onPress: () => void;
}) {
  const styled = styles.useVariants({ tone, size });
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(0.88);

  const glowStyle = useAnimatedStyle(() => {
    const t = glow ? clamp(glow.value * sign, 0, 1) : 0;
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
    paddingVertical: theme.spacing.lg,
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
        delete: {},
        keep: {},
        neutral: {},
      },
    },
  },
  glow: {
    position: 'absolute',
    variants: {
      tone: {
        delete: {
          borderColor: theme.colors.danger,
          boxShadow: `0px 0px 24px 4px ${withAlpha(theme.colors.danger, 0.6)}`,
        },
        keep: {
          borderColor: theme.colors.success,
          boxShadow: `0px 0px 24px 4px ${withAlpha(theme.colors.success, 0.6)}`,
        },
        neutral: {},
      },
    },
  },
  disabled: { opacity: 0.4 },
}));
