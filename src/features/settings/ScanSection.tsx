import React from 'react';
import { Alert } from 'react-native';

import { ListGroup, ListRow, toast } from '@/components';
import { BatteryLow, RotateCcw, WandSparkles } from '@/components/icons';
import { useDecisionsStore } from '@/features/scan/decisionsStore';
import { formatCount } from '@/lib/format';
import { useSettingsStore } from '@/store/useSettingsStore';

/** Settings group: how the background clutter scan behaves. */
export function ScanSection() {
  const scanInBackground = useSettingsStore(s => s.scanInBackground);
  const setScanInBackground = useSettingsStore(s => s.setScanInBackground);
  const pauseOnLowBattery = useSettingsStore(s => s.pauseOnLowBattery);
  const setPauseOnLowBattery = useSettingsStore(s => s.setPauseOnLowBattery);
  const keptCount = useDecisionsStore(s => s.kept.size);

  const resetKept = () =>
    Alert.alert(
      'Show kept photos again?',
      'Photos you swiped right come back to their months if they still look like clutter.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Show again',
          onPress: () => {
            useDecisionsStore.getState().resetKept();
            toast.show('Kept photos are back in their months');
          },
        },
      ],
    );

  return (
    <ListGroup
      title="Clutter scan"
      footer="Scanning in the background shows a notification while it works. It stops by itself when every month is done."
    >
      <ListRow
        icon={WandSparkles}
        title="Keep scanning when closed"
        subtitle="Finds clutter while you use other apps"
        toggle={{ value: scanInBackground, onChange: setScanInBackground }}
      />
      <ListRow
        icon={BatteryLow}
        title="Pause on low battery"
        subtitle="When unplugged, at 15% or less or with power saving on"
        toggle={{ value: pauseOnLowBattery, onChange: setPauseOnLowBattery }}
      />
      <ListRow
        icon={RotateCcw}
        title="Show kept photos again"
        value={keptCount > 0 ? formatCount(keptCount) : undefined}
        onPress={keptCount > 0 ? resetKept : undefined}
      />
    </ListGroup>
  );
}
