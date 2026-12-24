import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { Photo } from '@/features/gallery/api/mediaLibrary';
import { sanitizePhoto } from '@/features/scan/scanRecord';
import { zustandStorage } from '@/lib/storage';

import type { SwipeDirection } from '../swipeMotion';
import type { Batch, FinishedBatch } from './batchModel';

/**
 * The batch being swiped, persisted so a restart continues where the user
 * stopped. What was decided about each photo lives in decisionsStore.
 */
interface BatchState extends Batch {
  /** Batches finished so far (the first one is smaller). */
  completed: number;
  /** One step back only: undo reaches no further than this batch. */
  previous: FinishedBatch | null;
  open: (photos: readonly Photo[]) => void;
  swipe: (id: string) => void;
  /** Puts a swiped card back on top. */
  unswipe: (id: string) => void;
  /**
   * Its checkpoint card was swiped: closes the batch and opens the next one
   * with `next` (none yet: empty).
   */
  finish: (leftTo: SwipeDirection, next: readonly Photo[]) => void;
  /**
   * Back to the previous batch's checkpoint. The open batch is dropped; its
   * photos are undecided, so they come again in the next one.
   */
  reopenPrevious: () => void;
  /** Dev tooling: as if nothing was ever swiped. */
  reset: () => void;
}

type Persisted = Pick<
  BatchState,
  'photos' | 'swiped' | 'completed' | 'previous'
>;

const EMPTY: Persisted = {
  photos: [],
  swiped: [],
  completed: 0,
  previous: null,
};

function sanitizeCards({ photos, swiped }: Record<string, unknown>): Batch {
  const valid = (Array.isArray(photos) ? photos : [])
    .map(sanitizePhoto)
    .filter(photo => photo !== null);
  const ids = new Set(valid.map(p => p.id));
  return {
    photos: valid,
    swiped: Array.isArray(swiped) ? swiped.filter(id => ids.has(id)) : [],
  };
}

function sanitizePrevious(raw: unknown): FinishedBatch | null {
  if (raw === null || typeof raw !== 'object') {
    return null;
  }
  const value = raw as Record<string, unknown>;
  const cards = sanitizeCards(value);
  return cards.swiped.length === 0
    ? null
    : { ...cards, leftTo: value.leftTo === 'right' ? 'right' : 'left' };
}

/** Whatever was on disk → a valid batch. */
export function sanitizeBatch(raw: unknown): Persisted {
  if (raw === null || typeof raw !== 'object') {
    return EMPTY;
  }
  const value = raw as Record<string, unknown>;
  const { completed } = value;
  return {
    ...sanitizeCards(value),
    previous: sanitizePrevious(value.previous),
    completed:
      typeof completed === 'number' && completed > 0
        ? Math.floor(completed)
        : 0,
  };
}

export const useBatchStore = create<BatchState>()(
  persist(
    set => ({
      ...EMPTY,
      open: photos => set({ photos, swiped: [] }),
      swipe: id =>
        set(state => ({
          swiped: [...state.swiped.filter(other => other !== id), id],
        })),
      unswipe: id =>
        set(state => ({ swiped: state.swiped.filter(other => other !== id) })),
      finish: (leftTo, next) =>
        set(({ photos, swiped, completed }) => ({
          photos: next,
          swiped: [],
          completed: completed + 1,
          previous: { photos, swiped, leftTo },
        })),
      reopenPrevious: () =>
        set(({ previous, completed }) =>
          previous === null
            ? {}
            : {
                photos: previous.photos,
                swiped: previous.swiped,
                completed: Math.max(0, completed - 1),
                previous: null,
              },
        ),
      reset: () => set(EMPTY),
    }),
    {
      name: 'batch',
      version: 1,
      storage: createJSONStorage(() => zustandStorage),
      partialize: ({ photos, swiped, completed, previous }): Persisted => ({
        photos,
        swiped,
        completed,
        previous,
      }),
      migrate: persisted => sanitizeBatch(persisted) as BatchState,
      merge: (persisted, current) => ({
        ...current,
        ...sanitizeBatch(persisted),
      }),
    },
  ),
);
