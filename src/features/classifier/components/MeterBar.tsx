import React from 'react';
import { View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

type Tone = 'primary' | 'warning' | 'muted';

export interface MeterBarProps {
  /** 0…1 */
  value: number;
  tone?: Tone;
}

/** Thin horizontal bar for a probability or download progress (decorative). */
export function MeterBar({ value, tone = 'primary' }: MeterBarProps) {
  const clamped = Math.min(1, Math.max(0, value));
  return (
    <View style={styles.track} importantForAccessibility="no-hide-descendants">
      <View style={[styles.fill(clamped), styles[tone]]} />
    </View>
  );
}

const styles = StyleSheet.create(theme => ({
  track: {
    height: 6,
    borderRadius: theme.radii.full,
    backgroundColor: theme.colors.surfaceMuted,
    overflow: 'hidden',
  },
  fill: (value: number) => ({
    width: `${value * 100}%`,
    height: '100%',
    borderRadius: theme.radii.full,
  }),
  primary: { backgroundColor: theme.colors.primary },
  warning: { backgroundColor: theme.colors.warning },
  muted: { backgroundColor: theme.colors.borderStrong },
}));
