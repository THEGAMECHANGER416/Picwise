import React, { useMemo } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { Icon, Sheet, Text } from '@/components';
import { Check, CircleCheck } from '@/components/icons';
import type { MonthSummary } from '@/features/gallery/api/mediaLibrary';
import { useDecisionsStore } from '@/features/scan/decisionsStore';
import { formatMonth, type MonthKey } from '@/features/scan/months';
import { useScanResultsStore } from '@/features/scan/scanResultsStore';
import { formatCount } from '@/lib/format';
import { haptics } from '@/lib/haptics';

import { type MonthStats, monthStats } from '../deckModel';

export interface MonthSheetProps {
  visible: boolean;
  months: readonly MonthSummary[];
  selected: MonthKey | null;
  /** The month the scan is working on now. */
  scanning: MonthKey | null;
  onSelect: (month: MonthKey) => void;
  onClose: () => void;
}

function describe(summary: MonthSummary, stats: MonthStats, scanning: boolean) {
  const photos = `${formatCount(summary.count)} photo${
    summary.count === 1 ? '' : 's'
  }`;
  const complete = stats.scanned >= summary.count;
  if (stats.pending > 0) {
    return `${photos} · ${formatCount(stats.pending)} to swipe${
      complete ? '' : ' so far'
    }`;
  }
  if (complete) {
    return stats.marked > 0
      ? `${photos} · ${formatCount(stats.marked)} marked to delete`
      : `${photos} · All clean`;
  }
  if (scanning) {
    return `${photos} · Scanning ${Math.round(
      (stats.scanned / Math.max(1, summary.count)) * 100,
    )}%`;
  }
  return stats.scanned > 0
    ? `${photos} · ${Math.round(
        (stats.scanned / Math.max(1, summary.count)) * 100,
      )}% scanned`
    : `${photos} · Not scanned yet`;
}

/** Every month with photos: how much clutter is left in each, and where the scan is. */
export function MonthSheet({
  visible,
  months,
  selected,
  scanning,
  onSelect,
  onClose,
}: MonthSheetProps) {
  const { height } = useWindowDimensions();
  const byMonth = useScanResultsStore(s => s.byMonth);
  const kept = useDecisionsStore(s => s.kept);
  const marked = useDecisionsStore(s => s.marked);

  const rows = useMemo(() => {
    if (!visible) {
      return [];
    }
    const now = Date.now();
    const decided = (id: string) => kept.has(id) || marked.has(id);
    return months.map(summary => ({
      summary,
      stats: monthStats(
        byMonth[summary.month],
        decided,
        marked,
        summary.month,
        now,
      ),
    }));
  }, [visible, months, byMonth, kept, marked]);

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      accessibilityLabel="Choose a month"
    >
      <Text variant="title">Months</Text>
      <ScrollView
        style={styles.list(height)}
        showsVerticalScrollIndicator={false}
      >
        {rows.map(({ summary, stats }) => {
          const isSelected = summary.month === selected;
          const complete = stats.scanned >= summary.count;
          const clean = complete && stats.pending === 0;
          return (
            <Pressable
              key={summary.month}
              onPress={() => {
                haptics.selection();
                onSelect(summary.month);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              style={({ pressed }) => [
                styles.row,
                isSelected && styles.selected,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.body}>
                <Text variant="bodyStrong">{formatMonth(summary.month)}</Text>
                <Text variant="caption" color="tertiary">
                  {describe(summary, stats, summary.month === scanning)}
                </Text>
              </View>
              {stats.pending > 0 ? (
                <View style={styles.badge}>
                  <Text variant="label" color="brand" tabular>
                    {formatCount(stats.pending)}
                  </Text>
                </View>
              ) : clean ? (
                <Icon icon={CircleCheck} size={20} color="success" />
              ) : null}
              {isSelected ? (
                <Icon
                  icon={Check}
                  size={18}
                  color="primaryText"
                  strokeWidth={2.5}
                />
              ) : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create(theme => ({
  list: (screenHeight: number) => ({ maxHeight: screenHeight * 0.6 }),
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    paddingVertical: theme.spacing.md,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.radii.md,
  },
  selected: { backgroundColor: theme.colors.surfaceMuted },
  pressed: { opacity: 0.6 },
  body: { flex: 1, gap: theme.spacing.xxs },
  badge: {
    minWidth: 28,
    paddingHorizontal: theme.spacing.sm,
    height: 24,
    borderRadius: theme.radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primaryMuted,
  },
}));
