import React from 'react';
import { View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { Icon, Text } from '@/components';
import type { LucideIcon } from '@/components/icons';

export interface Feature {
  icon: LucideIcon;
  title: string;
  description: string;
}

/** Icon + two-line feature rows used across onboarding screens. */
export function FeatureList({ features }: { features: readonly Feature[] }) {
  return (
    <View style={styles.list}>
      {features.map(feature => (
        <View
          key={feature.title}
          style={styles.row}
          accessible
          accessibilityLabel={`${feature.title}. ${feature.description}`}
        >
          <View style={styles.iconWrap}>
            <Icon icon={feature.icon} size={18} color="primaryText" />
          </View>
          <View style={styles.body}>
            <Text variant="bodyStrong">{feature.title}</Text>
            <Text variant="caption" color="secondary">
              {feature.description}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create(theme => ({
  list: { gap: theme.spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: theme.radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primaryMuted,
  },
  body: { flex: 1, gap: theme.spacing.xxs },
}));
