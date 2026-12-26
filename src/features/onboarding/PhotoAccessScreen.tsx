import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import type { RootStackScreenProps } from '@/app/navigation/types';
import {
  Banner,
  Button,
  Icon,
  ScreenHeader,
  ScrollScreen,
  Text,
} from '@/components';
import { CloudOff, Lock, ShieldCheck, Trash2 } from '@/components/icons';
import {
  canReadPhotos,
  usePhotoAccess,
  usePhotoAccessStore,
} from '@/features/permissions/usePhotoAccess';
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
    description: 'Works offline once its AI model is downloaded.',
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
  const { access, request, openSettings } = usePhotoAccess();
  const [requesting, setRequesting] = useState(false);
  const [declined, setDeclined] = useState(false);
  // Set when we send the user to system Settings; on return (the access store
  // re-checks on foreground) we continue automatically if they granted it.
  const awaitingSettings = useRef(false);

  const blocked = access === 'blocked';
  // No photo library at all: Settings can't fix it; let the user continue.
  const unavailable = access === 'unavailable';
  const epoch = usePhotoAccessStore(s => s.epoch);

  // Back from Settings (the store re-checks on foreground): continue if they
  // granted access, otherwise stop waiting so a later grant elsewhere doesn't
  // skip this screen unexpectedly.
  useEffect(() => {
    if (!awaitingSettings.current) {
      return;
    }
    awaitingSettings.current = false;
    if (canReadPhotos(access)) {
      completeOnboarding();
    }
  }, [access, epoch, completeOnboarding]);

  const onAllow = async () => {
    if (requesting) {
      return;
    }
    if (unavailable) {
      completeOnboarding();
      return;
    }
    if (blocked) {
      awaitingSettings.current = true;
      openSettings();
      return;
    }
    setRequesting(true);
    const result = await request();
    setRequesting(false);
    if (canReadPhotos(result)) {
      completeOnboarding();
    } else {
      setDeclined(true);
    }
  };

  return (
    <ScrollScreen
      contentStyle={styles.content}
      footer={
        <>
          <Button
            label={
              unavailable
                ? 'Continue'
                : blocked
                ? 'Open Settings'
                : 'Allow photo access'
            }
            size="lg"
            fullWidth
            loading={requesting}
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
          Access is needed to find clutter. Here's our promise:
        </Text>
      </View>
      {unavailable ? (
        <Banner
          tone="warning"
          title="Photos aren't available"
          message="This device doesn't offer a photo library Picwise can read."
        />
      ) : blocked ? (
        <Banner
          tone="warning"
          title="Photo access is turned off"
          message="In Settings, open Permissions → Photos and videos, then choose Allow all."
        />
      ) : declined ? (
        <Banner
          tone="warning"
          title="Picwise can't help without photo access"
          message="Nothing leaves your phone. Tap below to try again."
        />
      ) : null}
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
