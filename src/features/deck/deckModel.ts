import type { MarkedPhoto } from '@/features/scan/decisionsStore';
import type { MonthKey } from '@/features/scan/months';
import {
  isClutter,
  isSettled,
  type ScoredPhoto,
  scoreRecord,
} from '@/features/scan/scanRecord';
import type { MonthRecords } from '@/features/scan/scanResultsStore';

/**
 * Pure deck logic (unit-tested): which photos are cards, in what order, and
 * a month's numbers for the month picker.
 */

export type DeckCard = ScoredPhoto;

/**
 * One card object per verdict (scoreRecord returns the same verdict for the
 * same record): an unchanged photo stays the same card across renders, so
 * the cards on screen don't re-render when a new result arrives.
 */
const cardCache = new WeakMap<object, DeckCard>();

function cardFor(
  photo: DeckCard['photo'],
  score: NonNullable<ReturnType<typeof scoreRecord>>,
): DeckCard {
  let card = cardCache.get(score);
  if (card === undefined || card.photo !== photo) {
    card = { photo, ...score };
    cardCache.set(score, card);
  }
  return card;
}

/** Clutter in `records` the user hasn't decided on, by photo id. */
export function pendingClutter(
  records: MonthRecords | undefined,
  isDecided: (id: string) => boolean,
  now: number,
): Map<string, DeckCard> {
  const out = new Map<string, DeckCard>();
  if (records === undefined) {
    return out;
  }
  for (const record of Object.values(records)) {
    const id = record.photo.id;
    if (isDecided(id)) {
      continue;
    }
    const score = scoreRecord(record, now);
    if (score !== null && isClutter(score)) {
      out.set(id, cardFor(record.photo, score));
    }
  }
  return out;
}

/**
 * The deck's order: the previous order kept as is (minus cards that left),
 * new cards appended, strongest clutter first. A card under the finger is
 * never reshuffled by a result arriving in the background.
 */
export function stableOrder(
  previous: readonly string[],
  cards: ReadonlyMap<string, DeckCard>,
): string[] {
  const kept = previous.filter(id => cards.has(id));
  const known = new Set(kept);
  const fresh = [...cards.values()]
    .filter(card => !known.has(card.photo.id))
    .sort((a, b) => b.probability - a.probability)
    .map(card => card.photo.id);
  return [...kept, ...fresh];
}

export interface MonthStats {
  /** Photos scanned (or given up on). */
  scanned: number;
  /** Clutter still to swipe. */
  pending: number;
  /** Swiped left in this month, waiting in Review. */
  marked: number;
}

export function monthStats(
  records: MonthRecords | undefined,
  isDecided: (id: string) => boolean,
  marked: ReadonlyMap<string, MarkedPhoto>,
  month: MonthKey,
  now: number,
): MonthStats {
  let scanned = 0;
  for (const record of Object.values(records ?? {})) {
    if (isSettled(record)) {
      scanned += 1;
    }
  }
  let markedHere = 0;
  for (const entry of marked.values()) {
    if (entry.month === month) {
      markedHere += 1;
    }
  }
  return {
    scanned,
    pending: pendingClutter(records, isDecided, now).size,
    marked: markedHere,
  };
}
