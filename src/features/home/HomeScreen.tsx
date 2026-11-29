import React from 'react';
import { StyleSheet, View } from 'react-native';

import type { RootStackScreenProps } from '@/app/navigation/types';
import { Screen, Text } from '@/components';
import { radii, spacing, useTheme } from '@/theme';

type Props = RootStackScreenProps<'Home'>;

export function HomeScreen(_props: Props) {
  const { colors } = useTheme();

  return (
    <Screen style={styles.container}>
      <View
        style={[styles.badge, { backgroundColor: colors.primary }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Text variant="title" color="textInverse">
          P
        </Text>
      </View>
      <Text variant="display" accessibilityRole="header">
        Picwise
      </Text>
      <Text variant="body" color="textSecondary" style={styles.tagline}>
        Smarter storage cleanup, right on your device.
      </Text>
    </Screen>
  );
}

const BADGE_SIZE = 72;

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  badge: {
    width: BADGE_SIZE,
    height: BADGE_SIZE,
    borderRadius: radii.xl,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xl,
  },
  tagline: {
    marginTop: spacing.sm,
    textAlign: 'center',
  },
});
