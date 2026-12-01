import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { Button, Sheet, Text, toast } from '@/components';
import { Download } from '@/components/icons';
import { toAppError } from '@/lib/errors';
import { formatBytes } from '@/lib/format';

import { isOnMeteredNetwork } from '../api/modelFiles';
import { MODEL_TOTAL_BYTES } from '../modelManifest';
import { useModelStore } from '../modelStore';

export interface ModelDownloadSheetProps {
  visible: boolean;
  onClose: () => void;
}

/**
 * Confirms the one-time model download: its size, that photos stay on the
 * device, and a heads-up when on mobile data (allowed, never blocked).
 */
export function ModelDownloadSheet({
  visible,
  onClose,
}: ModelDownloadSheetProps) {
  const startDownload = useModelStore(s => s.startDownload);
  const busy = useModelStore(s => s.busy);
  const [metered, setMetered] = useState(false);

  useEffect(() => {
    if (!visible) {
      return;
    }
    let active = true;
    isOnMeteredNetwork().then(value => {
      if (active) {
        setMetered(value);
      }
    });
    return () => {
      active = false;
    };
  }, [visible]);

  const confirm = async () => {
    try {
      await startDownload();
      onClose();
      toast.show('Downloading the AI model. You can keep using Picwise.');
    } catch (error) {
      toast.show(toAppError(error).userMessage, 'error');
    }
  };

  const size = formatBytes(MODEL_TOTAL_BYTES);
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      accessibilityLabel="Download AI model"
    >
      <View style={styles.copy}>
        <Text variant="title">Download the AI model?</Text>
        <Text variant="body" color="secondary">
          Picwise analyzes photos with an AI model that runs entirely on your
          phone. It's a one-time {size} download; your photos are never
          uploaded.
        </Text>
        {metered ? (
          <Text variant="bodyStrong" color="warning">
            You're on mobile data. This download uses {size} of your data plan.
          </Text>
        ) : null}
      </View>
      <View style={styles.actions}>
        <Button
          label={`Download ${size}`}
          icon={Download}
          size="lg"
          fullWidth
          loading={busy}
          onPress={confirm}
        />
        <Button label="Not now" variant="ghost" fullWidth onPress={onClose} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create(theme => ({
  copy: { gap: theme.spacing.sm },
  actions: { gap: theme.spacing.sm },
}));
