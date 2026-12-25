import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { Photo } from '@/features/gallery/api/mediaLibrary';
import { zustandStorage } from '@/lib/storage';

import { sanitizePhoto } from './scanRecord';

/**
 * What the user decided in the deck, persisted so a decision survives a
 * restart:
 * - kept: never shown again (until "Reset kept photos").
 * - marked: swiped left, waiting for the one batch delete in Review.
 *
 * Undo belongs to the batch being swiped (deck/batch/batchStore).
 */

export type Decision = 'keep' | 'delete';

export interface MarkedPhoto {
  photo: Photo;
  markedAt: number;
}

interface DecisionsState {
  kept: ReadonlySet<string>;
  /** By photo id, in the order they were marked. */
  marked: ReadonlyMap<string, MarkedPhoto>;
  decide: (photo: Photo, decision: Decision) => void;
  /** Takes a decision back: the photo is undecided clutter again. */
  undecide: (ids: Iterable<string>) => void;
  /** Forgets photos that are gone: deleted by us, or elsewhere. */
  forget: (ids: ReadonlySet<string>) => void;
  resetKept: () => void;
}

type Persisted = { kept: string[]; marked: MarkedPhoto[] };

export function sanitizeDecisions(raw: unknown): {
  kept: Set<string>;
  marked: Map<string, MarkedPhoto>;
} {
  const kept = new Set<string>();
  const marked = new Map<string, MarkedPhoto>();
  if (raw === null || typeof raw !== 'object') {
    return { kept, marked };
  }
  const value = raw as Record<string, unknown>;
  if (Array.isArray(value.kept)) {
    for (const id of value.kept) {
      if (typeof id === 'string') {
        kept.add(id);
      }
    }
  }
  if (Array.isArray(value.marked)) {
    for (const entry of value.marked) {
      if (entry === null || typeof entry !== 'object') {
        continue;
      }
      const { photo: rawPhoto, markedAt } = entry as Record<string, unknown>;
      const photo = sanitizePhoto(rawPhoto);
      if (photo !== null && !kept.has(photo.id)) {
        marked.set(photo.id, {
          photo,
          markedAt: typeof markedAt === 'number' ? markedAt : 0,
        });
      }
    }
  }
  return { kept, marked };
}

/** `state` without the decisions on `ids`; the same maps when none is there. */
function without(
  state: Pick<DecisionsState, 'kept' | 'marked'>,
  ids: ReadonlySet<string>,
): Pick<DecisionsState, 'kept' | 'marked'> {
  if (![...ids].some(id => state.marked.has(id) || state.kept.has(id))) {
    return state;
  }
  return {
    kept: new Set([...state.kept].filter(id => !ids.has(id))),
    marked: new Map([...state.marked].filter(([id]) => !ids.has(id))),
  };
}

export const useDecisionsStore = create<DecisionsState>()(
  persist(
    set => ({
      kept: new Set(),
      marked: new Map(),
      decide: (photo, decision) =>
        set(state => {
          const kept = new Set(state.kept);
          const marked = new Map(state.marked);
          kept.delete(photo.id);
          marked.delete(photo.id);
          if (decision === 'keep') {
            kept.add(photo.id);
          } else {
            marked.set(photo.id, { photo, markedAt: Date.now() });
          }
          return { kept, marked };
        }),
      undecide: ids => set(state => without(state, new Set(ids))),
      forget: ids => set(state => without(state, ids)),
      resetKept: () => set({ kept: new Set() }),
    }),
    {
      name: 'decisions',
      // 2: marks no longer carry the month they were made in.
      version: 2,
      storage: createJSONStorage(() => zustandStorage),
      partialize: ({ kept, marked }): Persisted => ({
        kept: [...kept],
        marked: [...marked.values()],
      }),
      migrate: persisted =>
        sanitizeDecisions(persisted) as unknown as DecisionsState,
      merge: (persisted, current) => ({
        ...current,
        ...sanitizeDecisions(persisted),
      }),
    },
  ),
);
