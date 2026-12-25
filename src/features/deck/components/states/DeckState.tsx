import React from 'react';

import { Skeleton } from '@/components';
import type { ModelStatus } from '@/features/classifier/api/modelFiles';
import {
  pauseScan,
  resumeScan,
  useScanStatus,
} from '@/features/scan/scanEngine';

import type { Deck } from '../../batch/useDeck';
import { AllClearState } from './AllClearState';
import { LiveScanState } from './LiveScanState';
import { ModelNeededState } from './ModelNeededState';
import { PausedState } from './PausedState';

export interface DeckStateProps {
  deck: Deck;
  modelStatus: ModelStatus | null;
  onDownload: () => void;
}

/** What takes the cards' place while there are none, by the deck's phase. */
export function DeckState({ deck, modelStatus, onDownload }: DeckStateProps) {
  const pauseReason = useScanStatus(s => s.pauseReason);
  const error = useScanStatus(s => s.error);
  const library = useScanStatus(s => s.library);

  switch (deck.phase) {
    case 'swiping':
      return null;
    case 'needs-model':
      return modelStatus === null ? (
        <Skeleton width="100%" height="100%" radius="xl" />
      ) : (
        <ModelNeededState
          status={modelStatus}
          library={library}
          ready={deck.found}
          onDownload={onDownload}
          onSwipeReady={deck.openBatch}
        />
      );
    case 'paused':
      return (
        <PausedState
          reason={pauseReason ?? 'user'}
          errorMessage={
            pauseReason === 'error' ? error?.userMessage : undefined
          }
          ready={deck.found}
          onResume={resumeScan}
          onSwipeReady={deck.openBatch}
        />
      );
    case 'all-clear':
      return <AllClearState />;
    case 'ready': // opens before the next paint
    case 'collecting':
      return <LiveScanState onPause={pauseScan} />;
  }
}
