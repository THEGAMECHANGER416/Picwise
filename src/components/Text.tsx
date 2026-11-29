import React from 'react';
import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { type ColorTokens, type TypographyVariant, useTheme } from '@/theme';

type TextColor = Extract<
  keyof ColorTokens,
  'textPrimary' | 'textSecondary' | 'textInverse' | 'primary' | 'danger'
>;

export interface TextProps extends RNTextProps {
  variant?: TypographyVariant;
  color?: TextColor;
}

export function Text({
  variant = 'body',
  color = 'textPrimary',
  style,
  ...rest
}: TextProps) {
  const { colors, typography } = useTheme();

  return (
    <RNText
      style={[typography[variant], { color: colors[color] }, style]}
      {...rest}
    />
  );
}
