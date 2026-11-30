import React from 'react';
import { View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { Text } from './Text';

/** Placeholder text wordmark ("picwise" + coral dot) until brand art exists. */
export function Wordmark() {
  return (
    <View
      style={styles.row}
      accessible
      accessibilityRole="header"
      accessibilityLabel="Picwise"
    >
      <Text variant="title">picwise</Text>
      <View style={styles.dot} />
    </View>
  );
}

const styles = StyleSheet.create(theme => ({
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 3 },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginBottom: 7,
    backgroundColor: theme.colors.primary,
  },
}));
