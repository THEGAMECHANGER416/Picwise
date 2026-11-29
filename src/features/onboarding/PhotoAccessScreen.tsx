import React from 'react';
import { View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import type { RootStackScreenProps } from '@/app/navigation/types';
import { Button, Icon, ScreenHeader, ScrollScreen, Text } from '@/components';
import { CloudOff, Lock, ShieldCheck, Trash2 } from '@/components/icons';
import { useSettingsStore } from '@/store/useSettingsStore';

import { type Feature, FeatureList } from './FeatureList';

const PROMISES: readonly Feature[] = [
  {
    icon: Lock,
    title: 'Stays on your phone',
    description: 'Photos are analysed on-device and never uploaded.',
  },
  {
    icon: CloudOff,
    title: 'No cloud, no account',
    description: 'Picwise works fully offline.',
  },
  {
    icon: Trash2,
    title: 'You approve every delete',
    description: 'Android asks you to confirm before anything is removed.',
  },
];

type Props = RootStackScreenProps<'PhotoAccess'>;

export function PhotoAccessScreen(_props: Props) {
  const completeOnboarding = useSettingsStore(s => s.completeOnboarding);

  // Checkpoint 3 requests the photo permission here before completing.
  const onAllow = () => completeOnboarding();

  return (
    <ScrollScreen
      contentStyle={styles.content}
      footer={
        <>
          <Button
            label="Allow photo access"
            size="lg"
            fullWidth
            onPress={onAllow}
          />
          <Text variant="caption" color="tertiary" align="center">
            You can change this anytime in Settings.
          </Text>
        </>
      }
    >
      <ScreenHeader />
      <View style={styles.bubble}>
        <Icon icon={ShieldCheck} size={32} color="primaryText" />
      </View>
      <View style={styles.copy}>
        <Text variant="display">Let Picwise see your photos</Text>
        <Text variant="body" color="secondary">
          Access is needed to find duplicates and clutter. Here's our promise:
        </Text>
      </View>
      <FeatureList features={PROMISES} />
    </ScrollScreen>
  );
}

const styles = StyleSheet.create(theme => ({
  content: {
    paddingHorizontal: theme.spacing.lg,
    gap: theme.spacing.xxl,
  },
  bubble: {
    width: 72,
    height: 72,
    borderRadius: theme.radii.xl,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primaryMuted,
  },
  copy: { gap: theme.spacing.sm },
}));
