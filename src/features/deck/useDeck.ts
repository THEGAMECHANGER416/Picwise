import { useCallback, useMemo, useRef } from 'react';

import {
  type Decision,
  type HistoryEntry,
  useDecisionsStore,
} from '@/features/scan/decisionsStore';
import type { MonthKey } from '@/features/scan/months';
import { useScanResultsStore } from '@/features/scan/scanResultsStore';

import { type DeckCard, pendingClutter, stableOrder } from './deckModel';

export interface Deck {
  /** Cards still to swipe, top first. */
  cards: readonly DeckCard[];
  decide: (card: DeckCard, decision: Decision) => void;
  /** Brings the last swiped card of this month back on top. */
  undo: () => HistoryEntry | null;
  canUndo: boolean;
}

/**
 * The month's deck: its clutter minus what the user already decided, in a
 * stable order (deckModel.stableOrder). Results found while swiping are
 * appended at the end; an undone card goes back on top.
 */
export function useDeck(month: MonthKey | null): Deck {
  const records = useScanResultsStore(s =>
    month === null ? undefined : s.byMonth[month],
  );
  const kept = useDecisionsStore(s => s.kept);
  const marked = useDecisionsStore(s => s.marked);
  const canUndo = useDecisionsStore(
    s => month !== null && s.history.some(h => h.month === month),
  );

  // The order lives across renders; it restarts when the month changes.
  const order = useRef<{
    month: MonthKey | null;
    ids: string[];
    cards: readonly DeckCard[];
  }>({ month: null, ids: [], cards: [] });

  const cards = useMemo(() => {
    const pending = pendingClutter(
      records,
      id => kept.has(id) || marked.has(id),
      Date.now(),
    );
    const same = order.current.month === month;
    const ids = stableOrder(same ? order.current.ids : [], pending);
    const next = ids.map(id => pending.get(id)!);
    // A result that didn't change the deck (most of them: not clutter, or
    // another month) keeps the same array, so the stack doesn't re-render.
    const previous = order.current.cards;
    const unchanged =
      same &&
      previous.length === next.length &&
      previous.every((card, i) => card === next[i]);
    const result = unchanged ? previous : next;
    order.current = { month, ids, cards: result };
    return result;
  }, [records, kept, marked, month]);

  const decide = useCallback(
    (card: DeckCard, decision: Decision) => {
      if (month !== null) {
        useDecisionsStore.getState().decide(card.photo, month, decision);
      }
    },
    [month],
  );

  const undo = useCallback(() => {
    if (month === null) {
      return null;
    }
    const { history } = useDecisionsStore.getState();
    const last = [...history].reverse().find(h => h.month === month);
    if (last === undefined) {
      return null;
    }
    // Pinned on top before the store changes (and the deck re-derives): it
    // is the card the user just swiped away, not a new find.
    if (order.current.month === month) {
      order.current = {
        ...order.current,
        ids: [last.id, ...order.current.ids.filter(id => id !== last.id)],
      };
    }
    return useDecisionsStore.getState().undo(month);
  }, [month]);

  return { cards, decide, undo, canUndo };
}
