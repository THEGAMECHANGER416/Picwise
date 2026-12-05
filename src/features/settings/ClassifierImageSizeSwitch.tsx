import React from 'react';
import { View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { ListRow, SegmentedControl, type SegmentedOption } from '@/components';
import { Ruler } from '@/components/icons';
import { releaseClassifier } from '@/features/classifier/classifier';
import { IMAGE_SIZES } from '@/features/classifier/imageSizes';
import {
  type ClassifierImageSize,
  useSettingsStore,
} from '@/store/useSettingsStore';

const OPTIONS: readonly SegmentedOption<ClassifierImageSize>[] = [
  { value: 'small', label: `${IMAGE_SIZES.small.maxDimension} px` },
  { value: 'medium', label: `${IMAGE_SIZES.medium.maxDimension} px` },
  { value: 'large', label: `${IMAGE_SIZES.large.maxDimension} px` },
];

/**
 * Dev-only: how large an image the AI model reads, to compare speed and
 * accuracy on a device. Results already shown are not re-run.
 */
export function ClassifierImageSizeSwitch() {
  const value = useSettingsStore(s => s.classifierImageSize);
  const setImageSize = useSettingsStore(s => s.setClassifierImageSize);

  const onChange = (size: ClassifierImageSize) => {
    setImageSize(size);
    // The batch size depends on it: free the model now, not on the next run.
    releaseClassifier().catch(() => undefined);
  };

  return (
    <View style={styles.root}>
      <ListRow
        icon={Ruler}
        title="AI image size"
        subtitle="Smaller is faster, larger reads finer detail"
      />
      <View style={styles.switcher}>
        <SegmentedControl
          options={OPTIONS}
          value={value}
          onChange={onChange}
          accessibilityLabel="AI image size"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create(theme => ({
  root: { paddingBottom: theme.spacing.lg },
  switcher: { paddingHorizontal: theme.spacing.lg },
}));
