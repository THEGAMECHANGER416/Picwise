import React from 'react';
import { View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { ListRow, SegmentedControl, type SegmentedOption } from '@/components';
import { Cpu } from '@/components/icons';
import {
  releaseClassifier,
  resetGpuCrashGuard,
} from '@/features/classifier/classifier';
import {
  type ClassifierBackend,
  useSettingsStore,
} from '@/store/useSettingsStore';

const OPTIONS: readonly SegmentedOption<ClassifierBackend>[] = [
  { value: 'gpu', label: 'GPU' },
  { value: 'cpu', label: 'CPU' },
];

/**
 * Dev-only: where the viewer's "Analyze" runs the AI model, to compare speed
 * on a device. The background scan always uses the CPU. Picking
 * GPU also clears the crash guard, so the GPU is tried again.
 */
export function ClassifierBackendSwitch() {
  const value = useSettingsStore(s => s.classifierBackend);
  const setBackend = useSettingsStore(s => s.setClassifierBackend);

  const onChange = (backend: ClassifierBackend) => {
    resetGpuCrashGuard();
    setBackend(backend);
    // Free the model loaded for the old backend now, not on the next run.
    releaseClassifier().catch(() => undefined);
  };

  return (
    <View style={styles.root}>
      <ListRow
        icon={Cpu}
        title="AI model runs on"
        subtitle="For Analyze only: scans always use the CPU, since the GPU stalls the whole phone's display"
      />
      <View style={styles.switcher}>
        <SegmentedControl
          options={OPTIONS}
          value={value}
          onChange={onChange}
          accessibilityLabel="AI model backend"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create(theme => ({
  root: { paddingBottom: theme.spacing.lg },
  switcher: { paddingHorizontal: theme.spacing.lg },
}));
