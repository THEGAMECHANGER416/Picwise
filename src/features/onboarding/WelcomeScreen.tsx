import React from 'react';
import { View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import type { RootStackScreenProps } from '@/app/navigation/types';
import { usePreload } from '@/app/navigation/usePreload';
import { Button, ScrollScreen, Text, Wordmark } from '@/components';
import { BadgeCheck, Copy, Smartphone } from '@/components/icons';

import { type Feature, FeatureList } from './FeatureList';
import { HeroCollage } from './HeroCollage';

const FEATURES: readonly Feature[] = [
  {
    icon: Copy,
    title: 'Finds the clutter',
    description: 'Blurry shots, screenshots, old downloads and more.',
  },
  {
    icon: Smartphone,
    title: '100% on your phone',
    description: 'Photos never leave your device. No account needed.',
  },
  {
    icon: BadgeCheck,
    title: "You're always in control",
    description: 'Nothing is deleted without your OK.',
  },
];

type Props = RootStackScreenProps<'Welcome'>;

export function WelcomeScreen({ navigation }: Props) {
  usePreload('PhotoAccess');

  return (
    <ScrollScreen
      contentStyle={styles.content}
      footer={
        <Button
          label="Get started"
          size="lg"
          fullWidth
          onPress={() => navigation.navigate('PhotoAccess')}
        />
      }
    >
      <Wordmark />
      <HeroCollage />
      <View style={styles.copy}>
        <Text variant="overline" color="brand">
          On-device AI
        </Text>
        <Text variant="display">Clean up your gallery, the smart way</Text>
        <Text variant="body" color="secondary">
          Picwise spots what you don't need so you can free up space in minutes.
        </Text>
      </View>
      <FeatureList features={FEATURES} />
    </ScrollScreen>
  );
}

const styles = StyleSheet.create(theme => ({
  content: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.sm,
    gap: theme.spacing.xxl,
  },
  copy: { gap: theme.spacing.sm },
}));
