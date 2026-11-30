import React from 'react';
import { useUnistyles } from 'react-native-unistyles';

import type { ColorTokens } from '@/theme';

import type { LucideIcon } from '../icons';

export interface IconProps {
  icon: LucideIcon;
  size?: number;
  color?: keyof ColorTokens;
  strokeWidth?: number;
}

/** Themed Lucide icon. Decorative by default (hidden from screen readers). */
export function Icon({
  icon: LucideComponent,
  size = 22,
  color = 'textPrimary',
  strokeWidth = 2,
}: IconProps) {
  const { theme } = useUnistyles();

  return (
    <LucideComponent
      size={size}
      color={theme.colors[color]}
      strokeWidth={strokeWidth}
      accessible={false}
      importantForAccessibility="no"
    />
  );
}
