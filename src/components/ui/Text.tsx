import React from 'react';
import { Text as RNText, type TextProps as RNTextProps } from 'react-native';
import { StyleSheet, type UnistylesVariants } from 'react-native-unistyles';

type Variants = UnistylesVariants<typeof styles>;

export interface TextProps extends RNTextProps {
  variant?: NonNullable<Variants['variant']>;
  color?: NonNullable<Variants['color']>;
  align?: NonNullable<Variants['align']>;
  /** Fixed-width digits so counters/sizes don't jitter as they change. */
  tabular?: boolean;
}

export function Text({
  variant = 'body',
  color = 'primary',
  align = 'auto',
  tabular = false,
  style,
  ...rest
}: TextProps) {
  const styled = styles.useVariants({ variant, color, align });

  return (
    <RNText
      style={[styled.text, tabular && styled.tabular, style]}
      maxFontSizeMultiplier={variant === 'display' ? 1.3 : 1.8}
      {...rest}
    />
  );
}

const styles = StyleSheet.create(theme => ({
  text: {
    // Android pads custom fonts with extra ascent/descent by default, which
    // pushes labels off-centre in buttons and inflates line boxes.
    includeFontPadding: false,
    variants: {
      variant: theme.typography,
      color: {
        primary: { color: theme.colors.textPrimary },
        secondary: { color: theme.colors.textSecondary },
        tertiary: { color: theme.colors.textTertiary },
        inverse: { color: theme.colors.textInverse },
        brand: { color: theme.colors.primaryText },
        onPrimary: { color: theme.colors.onPrimary },
        danger: { color: theme.colors.dangerText },
        onDanger: { color: theme.colors.onDanger },
        success: { color: theme.colors.success },
        warning: { color: theme.colors.warning },
        onMedia: { color: theme.colors.onMedia },
      },
      align: {
        auto: {},
        left: { textAlign: 'left' },
        center: { textAlign: 'center' },
        right: { textAlign: 'right' },
      },
    },
  },
  tabular: { fontVariant: ['tabular-nums'] },
}));
