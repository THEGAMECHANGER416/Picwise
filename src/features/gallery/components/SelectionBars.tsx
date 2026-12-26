import React from 'react';
import { View } from 'react-native';
import Animated, {
  FadeInDown,
  FadeInUp,
  FadeOutDown,
  FadeOutUp,
} from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { Button, IconButton, Text } from '@/components';
import { CheckCheck, Trash2, X } from '@/components/icons';
import { formatBytes, formatCount } from '@/lib/format';
import { motion } from '@/theme';

import { useSelectionStore } from '../selectionStore';

export interface SelectionHeaderProps {
  /** Number of photos available to select (loaded). */
  available: number;
  onClose: () => void;
  onSelectAll: () => void;
}

/**
 * Fixed top bar replacing the gallery header while selecting. Subscribes to
 * the count itself so the screen doesn't re-render on every (de)selection.
 */
export function SelectionHeader({
  available,
  onClose,
  onSelectAll,
}: SelectionHeaderProps) {
  const count = useSelectionStore(s => s.selected.size);

  return (
    <Animated.View
      entering={FadeInUp.duration(motion.duration.base)}
      exiting={FadeOutUp.duration(motion.duration.fast)}
      style={styles.header}
    >
      <IconButton
        icon={X}
        accessibilityLabel="Cancel selection"
        onPress={onClose}
      />
      <Text variant="heading" tabular style={styles.title}>
        {formatCount(count)} selected
      </Text>
      {count < available ? (
        <IconButton
          icon={CheckCheck}
          accessibilityLabel="Select all loaded photos"
          onPress={onSelectAll}
        />
      ) : null}
    </Animated.View>
  );
}

/** Fixed bottom bar with the selection summary and the delete action. */
export function SelectionActionBar({ onDelete }: { onDelete: () => void }) {
  const count = useSelectionStore(s => s.selected.size);
  const totalBytes = useSelectionStore(s => s.totalBytes);

  return (
    <Animated.View
      entering={FadeInDown.duration(motion.duration.base)}
      exiting={FadeOutDown.duration(motion.duration.fast)}
      style={styles.actionBar}
    >
      <View style={styles.summary}>
        <Text variant="bodyStrong" tabular>
          {count === 1 ? '1 photo' : `${formatCount(count)} photos`}
        </Text>
        <Text variant="caption" color="tertiary" tabular>
          {formatBytes(totalBytes)}
        </Text>
      </View>
      <Button
        label="Delete"
        icon={Trash2}
        variant="danger"
        onPress={onDelete}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create((theme, rt) => ({
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
    paddingTop: rt.insets.top + theme.spacing.xs,
    paddingBottom: theme.spacing.xs,
    paddingHorizontal: theme.spacing.xs,
    backgroundColor: theme.colors.background,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
  },
  title: { flex: 1 },
  actionBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    paddingTop: theme.spacing.md,
    paddingBottom: rt.insets.bottom + theme.spacing.md,
    paddingHorizontal: theme.spacing.lg,
    backgroundColor: theme.colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.colors.border,
  },
  summary: { flex: 1, gap: theme.spacing.xxs },
}));
