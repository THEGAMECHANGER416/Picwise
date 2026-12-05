import React, { useState } from 'react';
import { Alert } from 'react-native';

import { ListGroup, ListRow, toast } from '@/components';
import { CircleAlert, Cpu, Download, Trash2, X } from '@/components/icons';
import type { ModelStatus } from '@/features/classifier/api/modelFiles';
import { ModelDownloadSheet } from '@/features/classifier/components/ModelDownloadSheet';
import {
  MODEL_NAME,
  MODEL_TOTAL_BYTES,
} from '@/features/classifier/modelManifest';
import { describeProgress } from '@/features/classifier/modelStatusText';
import {
  useModelStatus,
  useModelStore,
} from '@/features/classifier/modelStore';
import { toAppError } from '@/lib/errors';
import { formatBytes } from '@/lib/format';

const SIZE = formatBytes(MODEL_TOTAL_BYTES);

function statusValue(status: ModelStatus | null): string | undefined {
  switch (status?.state) {
    case 'ready':
      return 'Downloaded';
    case 'absent':
      return 'Not downloaded';
    case 'failed':
      return 'Failed';
    default:
      return undefined; // in progress: the subtitle says it all
  }
}

/** Settings group: the on-device model's status, download, cancel, delete. */
export function AiModelSection() {
  const { status, busy } = useModelStatus();
  const cancelDownload = useModelStore(s => s.cancelDownload);
  const deleteModel = useModelStore(s => s.deleteModel);
  const [sheetVisible, setSheetVisible] = useState(false);

  const run = (action: () => Promise<void>, done: string) => {
    action().then(
      () => toast.show(done),
      (error: unknown) => toast.show(toAppError(error).userMessage, 'error'),
    );
  };

  const confirmCancel = () =>
    Alert.alert('Stop the download?', 'Progress so far will be discarded.', [
      { text: 'Keep downloading', style: 'cancel' },
      {
        text: 'Stop',
        style: 'destructive',
        onPress: () => run(cancelDownload, 'Download stopped'),
      },
    ]);

  const confirmDelete = () =>
    Alert.alert(
      'Delete the AI model?',
      `This frees ${SIZE}. You can download it again any time.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => run(deleteModel, 'AI model deleted'),
        },
      ],
    );

  const state = status?.state;
  const progress = status ? describeProgress(status) : null;

  return (
    <>
      <ListGroup
        title="AI model"
        footer="Photo analysis runs entirely on this device. The model is downloaded once and never sends your photos anywhere."
      >
        <ListRow
          icon={state === 'failed' ? CircleAlert : Cpu}
          iconColor={state === 'failed' ? 'warning' : undefined}
          title={`${MODEL_NAME} (${SIZE})`}
          subtitle={
            progress ??
            (state === 'failed' ? status?.error?.userMessage : undefined)
          }
          value={statusValue(status)}
        />
        {state === 'absent' || state === 'failed' ? (
          <ListRow
            icon={Download}
            title={state === 'failed' ? 'Retry download' : 'Download model'}
            onPress={busy ? undefined : () => setSheetVisible(true)}
          />
        ) : null}
        {state === 'downloading' ? (
          <ListRow
            icon={X}
            title="Stop download"
            onPress={busy ? undefined : confirmCancel}
            destructive
          />
        ) : null}
        {state === 'ready' ? (
          <ListRow
            icon={Trash2}
            title="Delete model"
            subtitle={`Frees ${SIZE}`}
            onPress={busy ? undefined : confirmDelete}
            destructive
          />
        ) : null}
      </ListGroup>
      <ModelDownloadSheet
        visible={sheetVisible}
        onClose={() => setSheetVisible(false)}
      />
    </>
  );
}
