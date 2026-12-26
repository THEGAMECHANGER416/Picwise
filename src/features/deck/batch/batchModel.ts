import { clutterConfig } from '@/config/clutterConfig';
import type { Photo } from '@/features/gallery/api/mediaLibrary';
import type { ScanPhase } from '@/features/scan/scanEngine';
import type { ScoredPhoto } from '@/features/scan/scanRecord';

import type { SwipeDirection } from '../swipeMotion';

/**
 * Pure rules of the batches (unit-tested). Cards come in batches: the deck
 * opens once enough clutter is found, its cards then stay as they are, and
 * the next batch fills in the background meanwhile.
 */

export interface Batch {
  /** Top card first. Fixed while the batch is open. Empty: none is open. */
  readonly photos: readonly Photo[];
  /** Ids already swiped, in that order. */
  readonly swiped: readonly string[];
}

/** The batch before the open one, kept so its checkpoint can be undone. */
export interface FinishedBatch extends Batch {
  /** Where its checkpoint card was swiped. */
  readonly leftTo: SwipeDirection;
}

/** How many cards the next batch waits for. */
export function targetSize(
  completed: number,
  config = clutterConfig.batch,
): number {
  return completed === 0 ? config.firstSize : config.size;
}

/** The next batch: the largest finds first. */
export function pickBatch(
  finds: readonly ScoredPhoto[],
  size: number,
): ScoredPhoto[] {
  return [...finds]
    .sort(
      (a, b) =>
        b.photo.sizeBytes - a.photo.sizeBytes || b.probability - a.probability,
    )
    .slice(0, size);
}

/**
 * The next batch, given what already shows of it under the checkpoint: those
 * cards stay in place, and new ones only fill up the end.
 */
export function pickNextBatch(
  shown: readonly ScoredPhoto[],
  finds: readonly ScoredPhoto[],
  size: number,
): ScoredPhoto[] {
  const rest = new Map(finds.map(find => [find.photo.id, find]));
  const staying: ScoredPhoto[] = [];
  for (const { photo } of shown) {
    const find = rest.get(photo.id);
    if (find !== undefined && rest.delete(photo.id)) {
      staying.push(find);
    }
  }
  return [...staying, ...pickBatch([...rest.values()], size)].slice(0, size);
}

/** The finds that are not waiting as cards in the open batch. */
export function outsideBatch(
  finds: readonly ScoredPhoto[],
  { photos, swiped }: Batch,
): readonly ScoredPhoto[] {
  if (photos.length === 0) {
    return finds;
  }
  const waiting = new Set(photos.map(p => p.id));
  // Swiped, yet undecided again (taken back in Review): for a later batch.
  swiped.forEach(id => waiting.delete(id));
  return finds.filter(find => !waiting.has(find.photo.id));
}

export type DeckPhase =
  /** There are cards to swipe. */
  | 'swiping'
  /** The next batch can open now. */
  | 'ready'
  /** The scan is filling the next batch. */
  | 'collecting'
  /** The scan is paused before the batch was full. */
  | 'paused'
  /** The AI model isn't on the phone. */
  | 'needs-model'
  /** Everything is scanned and swiped. */
  | 'all-clear';

export function deckPhase({
  cardsLeft,
  found,
  target,
  modelReady,
  scan,
}: {
  /** Cards still to swipe in the open batch, its checkpoint included. */
  cardsLeft: number;
  /** Finds waiting for the next batch. */
  found: number;
  target: number;
  modelReady: boolean;
  scan: ScanPhase;
}): DeckPhase {
  if (cardsLeft > 0) {
    return 'swiping';
  }
  if (found >= target) {
    return 'ready';
  }
  if (scan === 'done') {
    // Nothing more will come: a smaller, last batch.
    return found > 0 ? 'ready' : 'all-clear';
  }
  if (!modelReady) {
    return 'needs-model';
  }
  return scan === 'paused' ? 'paused' : 'collecting';
}
