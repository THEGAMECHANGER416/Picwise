import { useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';

import { useModelStatus } from '@/features/classifier/modelStore';
import { useDecisionsStore } from '@/features/scan/decisionsStore';
import { pendingFinds, scoredPhotoOf } from '@/features/scan/finds';
import { useScanStatus } from '@/features/scan/scanEngine';
import type { ScoredPhoto } from '@/features/scan/scanRecord';
import {
  recordOf,
  useScanResultsStore,
} from '@/features/scan/scanResultsStore';

import {
  checkpointCard,
  type DeckCard,
  type MarkedTotal,
  photoCard,
} from '../cards/deckCard';
import { type SwipeSide, swipeSides } from '../cards/swipeSides';
import { MOUNTED_CARDS, type SwipeDirection } from '../swipeMotion';
import {
  type DeckPhase,
  deckPhase,
  outsideBatch,
  pickBatch,
  pickNextBatch,
  targetSize,
} from './batchModel';
import { useBatchStore } from './batchStore';

export interface Deck {
  phase: DeckPhase;
  /**
   * Cards to swipe, top first: the open batch, its checkpoint, and under
   * that the next batch when it can open.
   */
  cards: readonly DeckCard[];
  /** Finds waiting for the next batch (0 while one is open). */
  found: number;
  /** Everything waiting in Review. */
  markedTotal: MarkedTotal;
  /** Carries out a swipe; says what it meant. */
  swipe: (card: DeckCard, direction: SwipeDirection) => SwipeSide['action'];
  /** Brings the last swiped card back on top; says where it had gone. */
  undo: () => { id: string; from: SwipeDirection } | null;
  canUndo: boolean;
  /**
   * Opens the next batch with what is found so far, full or not. A full one
   * opens by itself.
   */
  openBatch: () => void;
}

const NONE: readonly ScoredPhoto[] = [];

/** The finds the next batch can take, read once. */
function availableFinds() {
  const { photos } = pendingFinds(
    useScanResultsStore.getState().byMonth,
    useDecisionsStore.getState(),
    Date.now(),
  );
  return outsideBatch(photos, useBatchStore.getState());
}

/**
 * The deck: the open batch and what to show around it. A result that changes
 * neither the cards nor the phase doesn't re-render it, so swiping stays
 * smooth while the scan runs.
 */
export function useDeck(): Deck {
  const photos = useBatchStore(s => s.photos);
  const swiped = useBatchStore(s => s.swiped);
  const completed = useBatchStore(s => s.completed);
  const hasPrevious = useBatchStore(s => s.previous !== null);
  const kept = useDecisionsStore(s => s.kept);
  const marked = useDecisionsStore(s => s.marked);
  const { status: modelStatus } = useModelStatus();
  const scan = useScanStatus(s => s.phase);

  const waiting = useMemo(() => {
    const done = new Set(swiped);
    return photos.filter(p => !done.has(p.id));
  }, [photos, swiped]);

  // Photos deleted meanwhile have no result any more, and drop out.
  const finds = useScanResultsStore(
    useShallow(s => {
      const now = Date.now();
      return waiting
        .map(photo => scoredPhotoOf(s.byMonth, photo, now))
        .filter(find => find !== null);
    }),
  );

  // A batch whose photos are all gone before any was swiped ends silently.
  const open = finds.length > 0 || swiped.length > 0;
  const modelReady = modelStatus?.state === 'ready';

  // Only once it could show under the last cards; else constant, to not
  // re-render on every result.
  const shownNext = useRef(NONE);
  const upNext = useScanResultsStore(
    useShallow(s => {
      if (!open || finds.length >= MOUNTED_CARDS) {
        return NONE;
      }
      const available = outsideBatch(
        pendingFinds(s.byMonth, { kept, marked }, Date.now()).photos,
        { photos, swiped },
      );
      const size = targetSize(completed + 1);
      const next = deckPhase({
        cardsLeft: 0,
        found: available.length,
        target: size,
        modelReady,
        scan,
      });
      return next === 'ready'
        ? pickNextBatch(shownNext.current, available, size)
        : NONE;
    }),
  );
  useLayoutEffect(() => {
    shownNext.current = upNext;
  }, [upNext]);

  // Only matters without a batch; constant otherwise, to not re-render.
  const found = useScanResultsStore(s =>
    open
      ? 0
      : outsideBatch(
          pendingFinds(s.byMonth, { kept, marked }, Date.now()).photos,
          { photos, swiped },
        ).length,
  );
  const markedTotal = useMemo(() => {
    let bytes = 0;
    for (const entry of marked.values()) {
      bytes += entry.photo.sizeBytes;
    }
    return { count: marked.size, bytes };
  }, [marked]);
  const checkpoint = useMemo(
    () => checkpointCard(completed, markedTotal),
    [completed, markedTotal],
  );
  const cards = useMemo(
    () =>
      open
        ? [...finds.map(photoCard), checkpoint, ...upNext.map(photoCard)]
        : [],
    [open, finds, checkpoint, upNext],
  );
  const phase = deckPhase({
    cardsLeft: cards.length,
    found,
    target: targetSize(completed),
    modelReady,
    scan,
  });

  const swipe = useCallback(
    (card: DeckCard, direction: SwipeDirection) => {
      const { action } = swipeSides(card)[direction];
      const batch = useBatchStore.getState();
      switch (card.kind) {
        case 'photo':
          useDecisionsStore
            .getState()
            .decide(card.photo, action === 'delete' ? 'delete' : 'keep');
          batch.swipe(card.id);
          break;
        case 'checkpoint':
          // Opens exactly the cards already showing under it.
          batch.finish(
            direction,
            upNext.map(find => find.photo),
          );
          break;
      }
      return action;
    },
    [upNext],
  );

  // Not one taken back in Review, deleted or hidden from us: it has no
  // decision, or no card to bring back.
  const undoable = useScanResultsStore(s => {
    const byId = new Map(photos.map(p => [p.id, p]));
    return [...swiped].reverse().find(id => {
      const photo = byId.get(id);
      return (
        photo !== undefined &&
        (marked.has(id) || kept.has(id)) &&
        recordOf(s.byMonth, photo) !== undefined
      );
    });
  });
  // Never in the middle of a batch: its other cards would be dropped.
  const canReopen = hasPrevious && swiped.length === 0;
  const undo = useCallback(() => {
    const batch = useBatchStore.getState();
    if (undoable === undefined) {
      const { previous } = batch;
      if (previous === null || !canReopen) {
        return null;
      }
      batch.reopenPrevious();
      const { id } = checkpointCard(
        useBatchStore.getState().completed,
        markedTotal,
      );
      return { id, from: previous.leftTo };
    }
    const decisions = useDecisionsStore.getState();
    const from = decisions.marked.has(undoable) ? 'left' : 'right';
    decisions.undecide([undoable]);
    batch.unswipe(undoable);
    return { id: undoable, from } as const;
  }, [undoable, canReopen, markedTotal]);

  const openBatch = useCallback(() => {
    const next = pickBatch(
      availableFinds(),
      targetSize(useBatchStore.getState().completed),
    );
    if (next.length > 0) {
      useBatchStore.getState().open(next.map(find => find.photo));
    }
  }, []);
  // Before paint: no empty deck in between.
  useLayoutEffect(() => {
    if (phase === 'ready') {
      openBatch();
    }
  }, [phase, openBatch]);

  return {
    phase,
    cards,
    found,
    markedTotal,
    swipe,
    undo,
    canUndo: undoable !== undefined || canReopen,
    openBatch,
  };
}
