import React, { useCallback, useState } from 'react';
import { Linking, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { StyleSheet } from 'react-native-unistyles';

import type { RootStackScreenProps } from '@/app/navigation/types';
import { ListGroup, ListRow, ScreenHeader, ScrollScreen } from '@/components';
import {
  Bug,
  CloudOff,
  Info,
  Lock,
  RotateCcw,
  ShieldCheck,
  SunMoon,
  Trash2,
} from '@/components/icons';
import { logger } from '@/lib/logger';
import { appVersion } from '@/lib/version';
import { useSettingsStore } from '@/store/useSettingsStore';

import { ThemeSwitcher } from './ThemeSwitcher';

type Props = RootStackScreenProps<'Settings'>;

/** `openSettings` rejects on some OEM ROMs; never leave that unhandled. */
function openAppSettings() {
  Linking.openSettings().catch((error: unknown) =>
    logger.warn('Could not open app settings', { error }),
  );
}

export function SettingsScreen(_props: Props) {
  return (
    <ScrollScreen contentStyle={styles.content}>
      <ScreenHeader title="Settings" />

      <ListGroup title="Appearance">
        <View style={styles.themeRow}>
          <ListRow icon={SunMoon} title="Theme" />
          <View style={styles.switcher}>
            <ThemeSwitcher />
          </View>
        </View>
      </ListGroup>

      <ListGroup
        title="Privacy"
        footer="Picwise has no servers. Your photos and their analysis stay on this device."
      >
        <ListRow
          icon={Lock}
          title="On-device processing"
          subtitle="Photos are never uploaded"
        />
        <ListRow
          icon={CloudOff}
          title="Works offline"
          subtitle="No account or internet needed"
        />
        <ListRow
          icon={ShieldCheck}
          title="Photo access"
          subtitle="Manage in system settings"
          onPress={openAppSettings}
        />
      </ListGroup>

      <ListGroup title="About">
        <ListRow
          icon={Info}
          title="Version"
          value={`${appVersion.name} (${appVersion.code})`}
        />
      </ListGroup>

      {__DEV__ ? <DeveloperSection /> : null}
    </ScrollScreen>
  );
}

/** Dev-only tools for exercising error handling and onboarding. */
function DeveloperSection() {
  const resetOnboarding = useSettingsStore(s => s.resetOnboarding);
  const [shouldCrash, setShouldCrash] = useState(false);
  const [logCount, setLogCount] = useState(logger.count);

  // This screen is preloaded, so a count read at mount would go stale.
  useFocusEffect(
    useCallback(() => {
      setLogCount(logger.count());
    }, []),
  );

  if (shouldCrash) {
    throw new Error('Test error triggered from Settings');
  }

  return (
    <ListGroup title="Developer" footer="Only visible in debug builds.">
      <ListRow
        icon={Bug}
        title="Trigger test error"
        subtitle="Shows the screen error fallback"
        onPress={() => setShouldCrash(true)}
        destructive
      />
      <ListRow
        icon={RotateCcw}
        title="Replay onboarding"
        onPress={resetOnboarding}
      />
      <ListRow
        icon={Trash2}
        title="Clear error log"
        value={`${logCount} entries`}
        onPress={() => {
          logger.clear();
          setLogCount(0);
        }}
      />
    </ListGroup>
  );
}

const styles = StyleSheet.create(theme => ({
  content: {
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: theme.spacing.xl,
    gap: theme.spacing.xxl,
  },
  themeRow: { paddingBottom: theme.spacing.lg },
  switcher: { paddingHorizontal: theme.spacing.lg },
}));
