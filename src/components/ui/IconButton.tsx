import React from 'react';
import { type GestureResponderEvent, Pressable } from 'react-native';
import Animated from 'react-native-reanimated';
import { StyleSheet, type UnistylesVariants } from 'react-native-unistyles';

import { haptics } from '@/lib/haptics';
import type { ColorTokens } from '@/theme';

import type { LucideIcon } from '../icons';
import { Icon } from './Icon';
import { usePressScale } from './usePressScale';

type Variants = UnistylesVariants<typeof styles>;
type Variant = NonNullable<Variants['variant']>;
type Size = NonNullable<Variants['size']>;

export interface IconButtonProps {
  icon: LucideIcon;
  /** Required: icon-only controls must be named for screen readers. */
  accessibilityLabel: string;
  onPress: (event: GestureResponderEvent) => void;
  variant?: Variant;
  /** md: 48dp. sm: 40dp visual (touch area stays 48dp via hitSlop). */
  size?: Size;
  disabled?: boolean;
  testID?: string;
}

const iconColor: Record<Variant, keyof ColorTokens> = {
  plain: 'textPrimary',
  tonal: 'primaryText',
  filled: 'onPrimary',
  overlay: 'onMedia',
};

export function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  variant = 'plain',
  size = 'md',
  disabled = false,
  testID,
}: IconButtonProps) {
  const styled = styles.useVariants({ variant, size });
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(0.9);

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        onPress={event => {
          haptics.selection();
          onPress(event);
        }}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        disabled={disabled}
        hitSlop={size === 'sm' ? 4 : undefined}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ disabled }}
        testID={testID}
        style={[styled.container, disabled && styled.disabled]}
      >
        <Icon
          icon={icon}
          size={size === 'sm' ? 20 : 22}
          color={iconColor[variant]}
        />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create(theme => ({
  container: {
    borderRadius: theme.radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    variants: {
      variant: {
        plain: { backgroundColor: 'transparent' },
        tonal: { backgroundColor: theme.colors.primaryMuted },
        filled: { backgroundColor: theme.colors.primary },
        /** Floating over photos/media: legible on any image, in any theme. */
        overlay: { backgroundColor: theme.colors.mediaControl },
      },
      size: {
        md: { width: theme.hitTarget, height: theme.hitTarget },
        sm: { width: 40, height: 40 },
      },
    },
  },
  disabled: { opacity: 0.4 },
}));
