import React from 'react';
import { View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { Button, Text } from '@/components';
import { Pause } from '@/components/icons';
import { useScanStatus } from '@/features/scan/scanEngine';
import { formatBytes, formatCount } from '@/lib/format';

import {
  useCheckedCount,
  useNextBatch,
  usePendingFinds,
} from '../../batch/useFinds';
import { BackgroundScanButton } from '../BackgroundScanButton';
import { ScanProgressBar } from '../ScanProgressBar';
import { ScanSweep } from '../ScanSweep';
import { Panel } from './Panel';

/**
 * The next batch is filling: the photo the AI is looking at, and how far it
 * is. Every number is real. Reads them itself, so only this re-renders as
 * photos are checked.
 */
export function LiveScanState({ onPause }: { onPause: () => void }) {
  const current = useScanStatus(s => s.current);
  const { found, target } = useNextBatch();
  const { bytes } = usePendingFinds();
  const checked = useCheckedCount();
  const ready = Math.min(found, target);
  return (
    <Panel
      visual={<ScanSweep photo={current} />}
      title="Finding your biggest clutter"
      message={`${formatCount(checked)} checked · ${formatBytes(bytes)} found`}
    >
      <View
        style={styles.progress}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Cards ready"
        accessibilityValue={{ min: 0, max: target, now: ready }}
      >
        <Text variant="heading" align="center" tabular>
          {`${formatCount(ready)} of ${formatCount(target)} ready`}
        </Text>
        <ScanProgressBar value={ready / target} />
      </View>
      <BackgroundScanButton centered />
      <Button label="Pause" icon={Pause} variant="ghost" onPress={onPause} />
    </Panel>
  );
}

const styles = StyleSheet.create(theme => ({
  progress: { gap: theme.spacing.md },
}));
