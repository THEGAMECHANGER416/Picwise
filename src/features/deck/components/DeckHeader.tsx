import React, { memo } from 'react';
import { Pressable, View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { Icon, IconButton, Text } from '@/components';
import { ChevronDown, Images, Settings } from '@/components/icons';
import { formatMonth, type MonthKey } from '@/features/scan/months';
import { haptics } from '@/lib/haptics';

export interface DeckHeaderProps {
  month: MonthKey | null;
  onPickMonth: () => void;
  onOpenGallery: () => void;
  onOpenSettings: () => void;
}

/** Month switcher, gallery, settings. */
export const DeckHeader = memo(function DeckHeaderView({
  month,
  onPickMonth,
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
}));
