import React from 'react';
import { View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { Card, Skeleton, Text } from '@/components';
import { formatBytes, formatCount } from '@/lib/format';

import type { LibraryStats } from '../api/mediaLibrary';

export interface StorageSummaryProps {
  stats: LibraryStats | null;
  limited: boolean;
}

/** Photo count + space used (tabular digits so updates don't jitter). */
export function StorageSummary({ stats, limited }: StorageSummaryProps) {
  return (
    <Card style={styles.card}>
      <View style={styles.row}>
        <Stat
          label={limited ? 'Shared photos' : 'Photos'}
          value={stats ? formatCount(stats.count) : null}
        />
        <View style={styles.divider} />
        <Stat
          label="Space used"
          value={stats ? formatBytes(stats.totalBytes) : null}
        />
      </View>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string | null }) {
  return (
    <View
      style={styles.stat}
      accessible
      accessibilityLabel={value ? `${label}: ${value}` : `${label}: loading`}
    >
      {value ? (
        <Text variant="title" tabular>
          {value}
        </Text>
      ) : (
        <Skeleton width={88} height={28} />
      )}
      <Text variant="caption" color="tertiary">
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create(theme => ({
  card: { paddingVertical: theme.spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center' },
  stat: { flex: 1, alignItems: 'center', gap: theme.spacing.xxs },
  divider: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
    backgroundColor: theme.colors.borderStrong,
  },
}));
