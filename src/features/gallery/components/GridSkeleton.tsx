import React from 'react';
import { View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { Skeleton, SkeletonGroup } from '@/components';

import { GRID_GAP } from './PhotoTile';

export interface GridSkeletonProps {
  columns: number;
  tileSize: number;
  rows?: number;
}

/** Loading placeholder matching the real grid's geometry (one shared pulse). */
export function GridSkeleton({
  columns,
  tileSize,
  rows = 6,
}: GridSkeletonProps) {
  return (
    <SkeletonGroup style={styles.grid}>
      {Array.from({ length: columns * rows }, (_, i) => (
        <View key={i} style={styles.cell}>
          <Skeleton width={tileSize} height={tileSize} radius="xs" />
        </View>
      ))}
    </SkeletonGroup>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { padding: GRID_GAP / 2 },
});
