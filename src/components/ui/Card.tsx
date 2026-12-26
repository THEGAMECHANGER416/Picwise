import React from 'react';
import { View, type ViewProps } from 'react-native';
import { StyleSheet, type UnistylesVariants } from 'react-native-unistyles';

type Variant = NonNullable<UnistylesVariants<typeof styles>['variant']>;

export interface CardProps extends ViewProps {
  variant?: Variant;
}

/** Flat, hairline-bordered surface (consumer-app style; no heavy shadows). */
export function Card({ variant = 'outlined', style, ...rest }: CardProps) {
  const styled = styles.useVariants({ variant });
  return <View style={[styled.card, style]} {...rest} />;
}

const styles = StyleSheet.create(theme => ({
  card: {
    borderRadius: theme.radii.lg,
    padding: theme.spacing.lg,
    variants: {
      variant: {
        outlined: {
          backgroundColor: theme.colors.surface,
          borderWidth: 1,
          borderColor: theme.colors.border,
          boxShadow: theme.shadows.card,
        },
        muted: { backgroundColor: theme.colors.surfaceMuted },
        brand: { backgroundColor: theme.colors.primaryMuted },
      },
    },
  },
}));
