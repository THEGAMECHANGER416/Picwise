import type { ScoredPhoto } from '@/features/scan/scanRecord';

/**
 * The kinds of cards in the deck. All of them are swiped, stacked and undone
 * the same way; what makes a kind different is described in cardKinds.ts.
 */
interface CardBase {
  /** Unique in the stack, and the same again when the card is undone. */
  readonly id: string;
}

/** A photo that may be clutter. */
export interface PhotoCard extends CardBase, ScoredPhoto {
  readonly kind: 'photo';
}

/** Everything waiting in Review, earlier batches included. */
export interface MarkedTotal {
  readonly count: number;
  readonly bytes: number;
}

/** The last card of a batch: keep going, or review what was picked. */
export interface CheckpointCard extends CardBase {
  readonly kind: 'checkpoint';
  readonly marked: MarkedTotal;
}

export type DeckCard = PhotoCard | CheckpointCard;

const photoCards = new WeakMap<ScoredPhoto, PhotoCard>();

/** One card object per find, so an unchanged card doesn't render again. */
export function photoCard(find: ScoredPhoto): PhotoCard {
  let card = photoCards.get(find);
  if (card === undefined) {
    card = { kind: 'photo', id: find.photo.id, ...find };
    photoCards.set(find, card);
  }
  return card;
}

export function checkpointCard(
  /** Batches finished before this one. */
  batch: number,
  marked: MarkedTotal,
): CheckpointCard {
  return { kind: 'checkpoint', id: `checkpoint:${batch}`, marked };
}
