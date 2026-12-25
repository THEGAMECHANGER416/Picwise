import React from 'react';

import { Button } from '@/components';
import { Pause, Play } from '@/components/icons';
import type { PauseReason } from '@/features/scan/scanEngine';

import { PAUSE_COPY } from '../../copy';
import { Panel, PanelIcon } from './Panel';
import { SwipeReadyButton } from './SwipeReadyButton';

/** The scan is paused before the batch was full: why, and how to go on. */
export function PausedState({
  reason,
  errorMessage,
  ready,
  onResume,
  onSwipeReady,
}: {
  reason: PauseReason;
  errorMessage?: string;
  /** Cards found so far. */
  ready: number;
  onResume: () => void;
  onSwipeReady: () => void;
}) {
  const { short, long, action } = PAUSE_COPY[reason];
  return (
    <Panel
      visual={<PanelIcon icon={Pause} />}
      title={short}
      message={errorMessage ?? long}
    >
      {action !== null ? (
        <Button label={action} icon={Play} size="lg" onPress={onResume} />
      ) : null}
      <SwipeReadyButton count={ready} onPress={onSwipeReady} />
    </Panel>
  );
}
