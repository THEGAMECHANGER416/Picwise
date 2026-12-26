import React from 'react';

import { Button } from '@/components';
import { Download, WandSparkles } from '@/components/icons';
import type { ModelStatus } from '@/features/classifier/api/modelFiles';
import { describeProgress } from '@/features/classifier/modelStatusText';
import type { LibraryTotals } from '@/features/scan/libraryIndex';
import { formatBytes } from '@/lib/format';

import { photoCount } from '../../copy';
import { Panel, PanelIcon } from './Panel';
import { SwipeReadyButton } from './SwipeReadyButton';

export function ModelNeededState({
  status,
  library,
  ready,
  onDownload,
  onSwipeReady,
}: {
  status: ModelStatus | null;
  library: LibraryTotals | null;
  /** Cards found before the model was removed. */
  ready: number;
  onDownload: () => void;
  onSwipeReady: () => void;
}) {
  const toCheck =
    library !== null
      ? `${photoCount(library.count)} · ${formatBytes(
          library.bytes,
        )} ready to check.`
      : '';
  const progress = status ? describeProgress(status) : null;
  if (progress !== null) {
    return (
      <Panel
        visual={<PanelIcon icon={Download} breathing />}
        title="Getting the AI ready"
        message={`${progress}. Scanning starts as soon as it's done. ${toCheck}`.trim()}
      >
        <SwipeReadyButton count={ready} onPress={onSwipeReady} />
      </Panel>
    );
  }
  return (
    <Panel
      visual={<PanelIcon icon={WandSparkles} />}
      title="Let's find your clutter"
      message={`Picwise uses an AI model that runs only on your phone to find the clutter that takes up the most space. Your photos never leave the device. ${toCheck}`.trim()}
    >
      <Button
        label={
          status?.state === 'failed'
            ? 'Try the download again'
            : 'Download the AI model'
        }
        icon={Download}
        size="lg"
        onPress={onDownload}
      />
      <SwipeReadyButton count={ready} onPress={onSwipeReady} />
    </Panel>
  );
}
