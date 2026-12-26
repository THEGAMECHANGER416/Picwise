import React from 'react';
import { View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { Button, Sheet, Text } from '@/components';
import { Trash2 } from '@/components/icons';
import { formatBytes, formatCount } from '@/lib/format';

import type { RemoveMode } from '../api/mediaLibrary';

export interface DeleteSheetProps {
  visible: boolean;
  count: number;
  totalBytes: number;
  onConfirm: (mode: RemoveMode) => void;
  onCancel: () => void;
}

function photosLabel(count: number): string {
  return count === 1 ? 'this photo' : `${formatCount(count)} photos`;
}

/**
 * Picwise's own choice step (trash vs. permanent), shown before Android's
 * mandatory system confirmation. Trash is the safe, primary action.
 */
export function DeleteSheet({
  visible,
  count,
  totalBytes,
  onConfirm,
  onCancel,
}: DeleteSheetProps) {
  return (
    <Sheet
      visible={visible}
      onClose={onCancel}
      accessibilityLabel="Delete photos"
    >
      <View style={styles.copy}>
        <Text variant="title">Delete {photosLabel(count)}?</Text>
        <Text variant="body" color="secondary">
          {formatBytes(totalBytes)} · Trashed photos can be restored for 30 days
          from your phone's Recently deleted, then they're removed for good.
        </Text>
      </View>
      <View style={styles.actions}>
        <Button
          label="Move to trash"
          icon={Trash2}
          variant="danger"
          size="lg"
          fullWidth
          onPress={() => onConfirm('trash')}
        />
        <Button
          label="Delete permanently"
          variant="outline"
          size="lg"
          fullWidth
          accessibilityHint="Can't be undone. Frees space immediately."
          onPress={() => onConfirm('permanent')}
        />
        <Button label="Cancel" variant="ghost" fullWidth onPress={onCancel} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create(theme => ({
  copy: { gap: theme.spacing.sm },
  actions: { gap: theme.spacing.sm },
}));
