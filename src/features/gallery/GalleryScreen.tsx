import React from 'react';
import { View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import type { RootStackScreenProps } from '@/app/navigation/types';
import { usePreload } from '@/app/navigation/usePreload';
import { EmptyState, IconButton, Screen, Wordmark } from '@/components';
import { Images, Settings } from '@/components/icons';

type Props = RootStackScreenProps<'Gallery'>;

/** Placeholder until checkpoint 3 (permissions + MediaStore-backed grid). */
export function GalleryScreen({ navigation }: Props) {
  usePreload('Settings');

  return (
    <Screen style={styles.screen}>
      <View style={styles.header}>
        <Wordmark />
        <IconButton
          icon={Settings}
          accessibilityLabel="Settings"
          onPress={() => navigation.navigate('Settings')}
        />
      </View>
      <EmptyState
        icon={Images}
        title="Your gallery is up next"
        message="Photo loading and the storage summary arrive in the next update."
      />
    </Screen>
  );
}

const styles = StyleSheet.create(theme => ({
  screen: { paddingHorizontal: theme.spacing.lg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: theme.spacing.sm,
    marginRight: -theme.spacing.md,
  },
}));
