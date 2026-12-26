import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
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
  SunMoon,
  Trash2,
} from '@/components/icons';
import { useBatchStore } from '@/features/deck/batch/batchStore';
import { rescanAll } from '@/features/scan/scanEngine';
import { useScanResultsStore } from '@/features/scan/scanResultsStore';
import { getAppInfo } from '@/lib/appInfo';
import { logger } from '@/lib/logger';
import { useSettingsStore } from '@/store/useSettingsStore';

import { AiModelSection } from './AiModelSection';
import { ClassifierBackendSwitch } from './ClassifierBackendSwitch';
import { ClassifierImageSizeSwitch } from './ClassifierImageSizeSwitch';
import { PhotoAccessRow } from './PhotoAccessRow';
import { PrivacyPolicyRow } from './PrivacyPolicyRow';
import { ScanSection } from './ScanSection';
import { ThemeSwitcher } from './ThemeSwitcher';

type Props = RootStackScreenProps<'Settings'>;

export function SettingsScreen(_props: Props) {
  const appInfo = getAppInfo();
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
          subtitle="No account needed. Internet is only used to download the AI model."
        />
        <PhotoAccessRow />
        <PrivacyPolicyRow />
      </ListGroup>

      <ScanSection />

      <AiModelSection />

      <ListGroup title="About">
        <ListRow
          icon={Info}
          title="Version"
          value={`${appInfo.versionName} (${appInfo.versionCode})`}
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
      <ClassifierBackendSwitch />
      <ClassifierImageSizeSwitch />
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
        icon={RotateCcw}
        title="Clear scan results"
        subtitle="Every photo is scanned again"
        onPress={() => {
          useScanResultsStore.getState().clear();
          useBatchStore.getState().reset();
          rescanAll();
        }}
        destructive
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
