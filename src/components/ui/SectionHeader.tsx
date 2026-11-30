import React from 'react';
import { Pressable, View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { Text } from './Text';

export interface SectionHeaderProps {
  title: string;
  /**
   * 'rule': centred overline between hairlines (Zomato/Blinkit list divider).
   * 'inline': left-aligned heading with an optional trailing action.
   */
  variant?: 'rule' | 'inline';
  action?: { label: string; onPress: () => void };
}

export function SectionHeader({
  title,
  variant = 'inline',
  action,
}: SectionHeaderProps) {
  if (variant === 'rule') {
    return (
      <View style={styles.rule} accessibilityRole="header">
        <View style={styles.line} />
        <Text variant="overline" color="tertiary">
          {title}
        </Text>
        <View style={styles.line} />
      </View>
    );
  }

  return (
    <View style={styles.inline}>
      <Text variant="heading" accessibilityRole="header">
        {title}
      </Text>
      {action ? (
        <Pressable
          onPress={action.onPress}
          // 18dp label + 15dp each side = 48dp touch target.
          hitSlop={15}
          accessibilityRole="button"
        >
          <Text variant="label" color="brand">
            {action.label}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create(theme => ({
  rule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
  },
  line: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: theme.colors.borderStrong,
  },
  inline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
}));
