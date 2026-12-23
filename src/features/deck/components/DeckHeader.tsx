import React, { memo } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { ZoomIn, ZoomOut } from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { Icon, IconButton, Text } from '@/components';
import { ChevronDown, Images, Settings, Trash2 } from '@/components/icons';
import { formatMonth, type MonthKey } from '@/features/scan/months';
import { formatCount } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { motion } from '@/theme';

export interface DeckHeaderProps {
  month: MonthKey | null;
  markedCount: number;
  onPickMonth: () => void;
  onReview: () => void;
  onOpenGallery: () => void;
  onOpenSettings: () => void;
}

/** Month switcher, the delete list (when it has photos), gallery, settings. */
export const DeckHeader = memo(function DeckHeaderView({
  month,
  markedCount,
  onPickMonth,
  onReview,
  onOpenGallery,
  onOpenSettings,
}: DeckHeaderProps) {
  return (
    <View style={styles.bar}>
      <Pressable
        onPress={() => {
          haptics.selection();
          onPickMonth();
        }}
        disabled={month === null}
        accessibilityRole="button"
        accessibilityLabel={
          month ? `${formatMonth(month)}. Change month` : 'Change month'
        }
        style={({ pressed }) => [styles.monthPill, pressed && styles.pressed]}
      >
        <Text variant="title" numberOfLines={1} style={styles.monthText}>
          {month ? formatMonth(month) : 'Picwise'}
        </Text>
        {month ? <Icon icon={ChevronDown} size={20} strokeWidth={2.5} /> : null}
      </Pressable>
      <View style={styles.actions}>
        {markedCount > 0 ? (
          <Animated.View
            entering={ZoomIn.duration(motion.duration.slow)}
            exiting={ZoomOut.duration(motion.duration.base)}
          >
            <Pressable
              onPress={() => {
                haptics.selection();
                onReview();
              }}
              accessibilityRole="button"
              accessibilityLabel={`Review ${markedCount} photos to delete`}
              style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
            >
              <Icon
                icon={Trash2}
                size={15}
                color="dangerText"
                strokeWidth={2.5}
              />
              <Text variant="label" color="danger" tabular>
                {formatCount(markedCount)}
              </Text>
            </Pressable>
          </Animated.View>
        ) : null}
        <IconButton
          icon={Images}
          accessibilityLabel="All photos"
          onPress={onOpenGallery}
        />
        <IconButton
          icon={Settings}
          accessibilityLabel="Settings"
          onPress={onOpenSettings}
        />
      </View>
    </View>
  );
});

const styles = StyleSheet.create(theme => ({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: theme.spacing.lg,
    paddingRight: theme.spacing.xs,
    minHeight: theme.hitTarget + theme.spacing.sm,
  },
  monthPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
    flexShrink: 1,
    paddingVertical: theme.spacing.xs,
  },
  monthText: { flexShrink: 1 },
  pressed: { opacity: 0.6 },
  actions: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
    height: 34,
    paddingHorizontal: theme.spacing.md,
    marginRight: theme.spacing.xs,
    borderRadius: theme.radii.full,
    backgroundColor: theme.colors.dangerMuted,
  },
}));
