import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { Icon, Text } from '@/components';
import { Check, Smartphone } from '@/components/icons';
import {
  keepScanningInBackground,
  useScanStatus,
} from '@/features/scan/scanEngine';
import { haptics } from '@/lib/haptics';

/**
 * Lets the running scan go on while the app is minimized. Always the user's
 * own tap, for this scan only: Google Play doesn't allow a background service
 * like this one to start by itself. Same height before and after the tap, so
 * the cards below don't move.
 */
export function BackgroundScanButton({ centered = false }) {
  const background = useScanStatus(s => s.background);
  const [asking, setAsking] = useState(false);
  const row = [styles.row, centered && styles.centered];
  if (background) {
    return (
      <View style={row}>
        <Icon icon={Check} size={13} color="textSecondary" />
        <Text variant="label" color="secondary">
          Keeps scanning when you leave the app
        </Text>
      </View>
    );
  }
  const onPress = async () => {
    haptics.selection();
    setAsking(true);
    await keepScanningInBackground();
    setAsking(false);
  };
  return (
    <Pressable
      onPress={onPress}
      disabled={asking}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel="Keep scanning in the background"
      style={({ pressed }) => [row, pressed && styles.pressed]}
    >
      <Icon icon={Smartphone} size={13} color="primaryText" />
      <Text variant="label" color="brand">
        Keep scanning in the background
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create(theme => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: theme.spacing.xs,
    paddingVertical: theme.spacing.xxs,
  },
  centered: { alignSelf: 'center' },
  pressed: { opacity: 0.7 },
}));
