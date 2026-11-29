import React from 'react';
import { View } from 'react-native';
import { StyleSheet, type UnistylesVariants } from 'react-native-unistyles';

import type { ColorTokens } from '@/theme';

import {
  CircleAlert,
  CircleCheck,
  Info,
  type LucideIcon,
  TriangleAlert,
} from '../icons';
import { Button } from './Button';
import { Icon } from './Icon';
import { Text } from './Text';

type Tone = NonNullable<UnistylesVariants<typeof styles>['tone']>;

export interface BannerProps {
  tone?: Tone;
  title: string;
  message?: string;
  action?: { label: string; onPress: () => void };
}

const toneIcon: Record<Tone, { icon: LucideIcon; color: keyof ColorTokens }> = {
  info: { icon: Info, color: 'primaryText' },
  warning: { icon: TriangleAlert, color: 'warning' },
  danger: { icon: CircleAlert, color: 'dangerText' },
  success: { icon: CircleCheck, color: 'success' },
};

export function Banner({ tone = 'info', title, message, action }: BannerProps) {
  const styled = styles.useVariants({ tone });
  const { icon, color } = toneIcon[tone];

  return (
    <View
      style={styled.container}
      accessibilityRole={tone === 'danger' ? 'alert' : 'summary'}
    >
      <View style={styled.row}>
        <Icon icon={icon} color={color} size={20} />
        <View style={styled.body}>
          <Text variant="label">{title}</Text>
          {message ? (
            <Text variant="caption" color="secondary">
              {message}
            </Text>
          ) : null}
        </View>
      </View>
      {action ? (
        <Button
          label={action.label}
          onPress={action.onPress}
          variant="ghost"
          size="sm"
          style={styled.action}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create(theme => ({
  container: {
    borderRadius: theme.radii.md,
    padding: theme.spacing.md,
    gap: theme.spacing.xs,
    variants: {
      tone: {
        info: { backgroundColor: theme.colors.primaryMuted },
        warning: { backgroundColor: theme.colors.warningMuted },
        danger: { backgroundColor: theme.colors.dangerMuted },
        success: { backgroundColor: theme.colors.successMuted },
      },
    },
  },
  row: { flexDirection: 'row', gap: theme.spacing.md },
  body: { flex: 1, gap: theme.spacing.xxs },
  action: { alignSelf: 'flex-end' },
}));
