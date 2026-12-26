import React from 'react';
import {
  ActivityIndicator,
  type GestureResponderEvent,
  Pressable,
  type StyleProp,
  View,
  type ViewStyle,
} from 'react-native';
import Animated from 'react-native-reanimated';
import {
  StyleSheet,
  type UnistylesVariants,
  useUnistyles,
} from 'react-native-unistyles';

import { haptics } from '@/lib/haptics';
import type { ColorTokens } from '@/theme';

import type { LucideIcon } from '../icons';
import { Icon } from './Icon';
import { Text, type TextProps } from './Text';
import { usePressScale } from './usePressScale';

type Variants = UnistylesVariants<typeof styles>;
type Variant = NonNullable<Variants['variant']>;
type Size = NonNullable<Variants['size']>;

export interface ButtonProps {
  label: string;
  onPress: (event: GestureResponderEvent) => void;
  variant?: Variant;
  size?: Size;
  icon?: LucideIcon;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  accessibilityHint?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

const content: Record<
  Variant,
  { text: TextProps['color']; token: keyof ColorTokens }
> = {
  primary: { text: 'onPrimary', token: 'onPrimary' },
  secondary: { text: 'primary', token: 'textPrimary' },
  outline: { text: 'primary', token: 'textPrimary' },
  ghost: { text: 'brand', token: 'primaryText' },
  danger: { text: 'onDanger', token: 'onDanger' },
};

const iconSize: Record<Size, number> = { sm: 15, md: 17, lg: 18 };
// Visual heights are compact; hitSlop restores the 48dp touch target.
const hitSlop: Record<Size, number | undefined> = {
  sm: 6,
  md: 2,
  lg: undefined,
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  loading = false,
  disabled = false,
  fullWidth = false,
  accessibilityHint,
  testID,
  style,
}: ButtonProps) {
  const styled = styles.useVariants({ variant, size });
  const { animatedStyle, onPressIn, onPressOut } = usePressScale();
  const inactive = disabled || loading;
  const { text, token } = content[variant];

  const handlePress = (event: GestureResponderEvent) => {
    haptics.light();
    onPress(event);
  };

  return (
    <Animated.View
      style={[animatedStyle, fullWidth && styled.fullWidth, style]}
    >
      <Pressable
        onPress={handlePress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        disabled={inactive}
        hitSlop={hitSlop[size]}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ disabled: inactive, busy: loading }}
        testID={testID}
        style={[styled.container, inactive && styled.inactive]}
      >
        {loading ? (
          <ButtonSpinner token={token} />
        ) : (
          <View style={styled.content}>
            {icon ? (
              <Icon
                icon={icon}
                size={iconSize[size]}
                color={token}
                strokeWidth={2.25}
              />
            ) : null}
            <Text
              variant={size === 'sm' ? 'label' : 'button'}
              color={text}
              numberOfLines={1}
            >
              {label}
            </Text>
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

/** Isolated so only the spinner (not every Button) re-renders on theme change. */
function ButtonSpinner({ token }: { token: keyof ColorTokens }) {
  const { theme } = useUnistyles();
  return <ActivityIndicator size="small" color={theme.colors[token]} />;
}

const styles = StyleSheet.create(theme => ({
  fullWidth: { alignSelf: 'stretch' },
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    variants: {
      variant: {
        primary: { backgroundColor: theme.colors.primary },
        secondary: { backgroundColor: theme.colors.surfaceMuted },
        outline: {
          backgroundColor: 'transparent',
          borderWidth: 1,
          borderColor: theme.colors.borderStrong,
        },
        ghost: { backgroundColor: 'transparent' },
        danger: { backgroundColor: theme.colors.danger },
      },
      size: {
        sm: {
          height: 36,
          paddingHorizontal: theme.spacing.md,
          borderRadius: theme.radii.sm,
        },
        md: {
          height: 46,
          paddingHorizontal: theme.spacing.lg,
          borderRadius: theme.radii.md,
        },
        lg: {
          height: 52,
          paddingHorizontal: theme.spacing.xl,
          borderRadius: theme.radii.md,
        },
      },
    },
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs + theme.spacing.xxs,
  },
  inactive: { opacity: 0.45 },
}));
