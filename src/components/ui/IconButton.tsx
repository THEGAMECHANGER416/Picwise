import React from 'react';
import { type GestureResponderEvent, Pressable } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import Animated from 'react-native-reanimated';
import { StyleSheet, type UnistylesVariants } from 'react-native-unistyles';

import { haptics } from '@/lib/haptics';
import type { ColorTokens } from '@/theme';

import { Icon } from './Icon';
import { usePressScale } from './usePressScale';

type Variant = NonNullable<UnistylesVariants<typeof styles>['variant']>;

export interface IconButtonProps {
  icon: LucideIcon;
  /** Required: icon-only controls must be named for screen readers. */
  accessibilityLabel: string;
  onPress: (event: GestureResponderEvent) => void;
  variant?: Variant;
  disabled?: boolean;
  testID?: string;
}

const iconColor: Record<Variant, keyof ColorTokens> = {
  plain: 'textPrimary',
  tonal: 'primaryText',
  filled: 'onPrimary',
};

export function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  variant = 'plain',
  disabled = false,
  testID,
}: IconButtonProps) {
  const styled = styles.useVariants({ variant });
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
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ disabled }}
        testID={testID}
        style={[styled.container, disabled && styled.disabled]}
      >
        <Icon icon={icon} color={iconColor[variant]} />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create(theme => ({
  container: {
    width: theme.hitTarget,
    height: theme.hitTarget,
    borderRadius: theme.radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    variants: {
      variant: {
        plain: { backgroundColor: 'transparent' },
        tonal: { backgroundColor: theme.colors.primaryMuted },
        filled: { backgroundColor: theme.colors.primary },
      },
    },
  },
  disabled: { opacity: 0.4 },
}));
