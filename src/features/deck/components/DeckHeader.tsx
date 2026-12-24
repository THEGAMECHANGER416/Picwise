import React, { memo } from 'react';
import { View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { IconButton, Text } from '@/components';
import { Images, Settings } from '@/components/icons';
import { formatBytes } from '@/lib/format';

import { usePendingFinds } from '../batch/useFinds';

export interface DeckHeaderProps {
  onOpenGallery: () => void;
  onOpenSettings: () => void;
}

/** The space found so far (still to decide on), gallery, settings. */
export const DeckHeader = memo(function DeckHeaderView({
  onOpenGallery,
  onOpenSettings,
}: DeckHeaderProps) {
  const { bytes } = usePendingFinds();
  return (
    <View style={styles.bar}>
      <Text
        variant="title"
        numberOfLines={1}
        style={styles.title}
        accessibilityRole="header"
        tabular
      >
        {bytes > 0 ? (
          <>
            <Text variant="title" color="brand" tabular>
              {formatBytes(bytes)}
            </Text>
            {' to clear'}
          </>
        ) : (
          'Picwise'
        )}
      </Text>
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
  title: { flexShrink: 1 },
  actions: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
  },
}));
