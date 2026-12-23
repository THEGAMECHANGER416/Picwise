import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { Photo } from '@/features/gallery/api/mediaLibrary';
import { zustandStorage } from '@/lib/storage';

import { isMonthKey, type MonthKey } from './months';
import { sanitizePhoto } from './scanRecord';

/**
 * What the user decided in the deck, persisted so a decision survives a
 * restart:
 * - kept: never shown again (until "Reset kept photos").
 * - marked: swiped left, waiting for the one batch delete in Review.
 *
 * Undo is per session (not persisted): it walks back this session's swipes.
 */

export type Decision = 'keep' | 'delete';

export interface MarkedPhoto {
  photo: Photo;
  month: MonthKey;
  markedAt: number;
}

export interface HistoryEntry {
  id: string;
  month: MonthKey;
  decision: Decision;
}

/** Undo steps kept (per session). */
export const MAX_HISTORY = 100;

interface DecisionsState {
  kept: ReadonlySet<string>;
  /** By photo id, in the order they were marked. */
  marked: ReadonlyMap<string, MarkedPhoto>;
  history: readonly HistoryEntry[];
  decide: (photo: Photo, month: MonthKey, decision: Decision) => void;
  /**
   * Reverts the latest decision made in `month`. Returns it, or null when
   * there is nothing to undo there.
   */
  undo: (month: MonthKey) => HistoryEntry | null;
  /** Takes a photo off the delete list (Review): it returns to its deck. */
  unmark: (id: string) => void;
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
      const {
        photo: rawPhoto,
        month,
        markedAt,
      } = entry as Record<string, unknown>;
      const photo = sanitizePhoto(rawPhoto);
      if (photo !== null && isMonthKey(month) && !kept.has(photo.id)) {
        marked.set(photo.id, {
          photo,
          month,
          markedAt: typeof markedAt === 'number' ? markedAt : 0,
        });
      }
    }
  }
  return { kept, marked };
}

export const useDecisionsStore = create<DecisionsState>()(
  persist(
    (set, get) => ({
      kept: new Set(),
      marked: new Map(),
      history: [],
      decide: (photo, month, decision) =>
        set(state => {
          const kept = new Set(state.kept);
          const marked = new Map(state.marked);
          if (decision === 'keep') {
            kept.add(photo.id);
            marked.delete(photo.id);
          } else {
            kept.delete(photo.id);
            marked.set(photo.id, { photo, month, markedAt: Date.now() });
          }
          const history = [
            ...state.history,
            { id: photo.id, month, decision },
          ].slice(-MAX_HISTORY);
          return { kept, marked, history };
        }),
      undo: month => {
        const { history } = get();
        let index = -1;
        for (let i = history.length - 1; i >= 0; i--) {
          if (history[i]!.month === month) {
            index = i;
            break;
          }
        }
        if (index < 0) {
          return null;
        }
        const entry = history[index]!;
        set(state => {
          const kept = new Set(state.kept);
          const marked = new Map(state.marked);
          kept.delete(entry.id);
          marked.delete(entry.id);
          return {
            kept,
            marked,
            history: state.history.filter((_, i) => i !== index),
          };
        });
        return entry;
      },
      unmark: id =>
        set(state => {
          if (!state.marked.has(id)) {
            return state;
          }
          const marked = new Map(state.marked);
          marked.delete(id);
          // Its swipe is no longer what happened: don't let undo replay it.
          return {
            marked,
            history: state.history.filter(h => h.id !== id),
          };
        }),
      forget: ids =>
        set(state => {
          if (
            ![...ids].some(id => state.marked.has(id) || state.kept.has(id))
          ) {
            return state;
          }
          const kept = new Set([...state.kept].filter(id => !ids.has(id)));
          const marked = new Map(
            [...state.marked].filter(([id]) => !ids.has(id)),
          );
          return {
            kept,
            marked,
            history: state.history.filter(h => !ids.has(h.id)),
          };
        }),
      resetKept: () =>
        set(state => ({
          kept: new Set(),
          history: state.history.filter(h => h.decision !== 'keep'),
        })),
    }),
    {
      name: 'decisions',
      version: 1,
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

/** Ids that should not be in any deck. */
export function isDecided(
  state: Pick<DecisionsState, 'kept' | 'marked'>,
  id: string,
): boolean {
  return state.kept.has(id) || state.marked.has(id);
}
