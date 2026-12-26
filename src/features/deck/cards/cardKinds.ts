import type React from 'react';

import { formatBytes, formatDate } from '@/lib/format';

import { CheckpointFace, checkpointText } from './CheckpointFace';
import type { DeckCard } from './deckCard';
import { PhotoFace } from './PhotoFace';

export interface CardFaceProps<C extends DeckCard> {
  card: C;
  height: number;
}

/** Everything the stack needs to know about one kind of card. */
interface CardKind<C extends DeckCard> {
  /** What is on the card. The stack adds its motion, glow and stamps. */
  Face: React.ComponentType<CardFaceProps<C>>;
  /** Holding the card shows its photo whole. */
  peekable: boolean;
  /** An image to load before the card is mounted. */
  preloadUri?: (card: C) => string;
  accessibility: {
    role: 'image' | 'text';
    label: (card: C) => string;
    hint: (card: C) => string;
  };
}

/**
 * To add a kind of card: its type in deckCard.ts, its two sides in
 * swipeSides.ts, an entry here, and what a swipe does in useDeck. TypeScript
 * points at each place that is still missing.
 */
const CARD_KINDS: {
  [K in DeckCard['kind']]: CardKind<Extract<DeckCard, { kind: K }>>;
} = {
  photo: {
    Face: PhotoFace,
    peekable: true,
    preloadUri: card => card.photo.uri,
    accessibility: {
      role: 'image',
      label: ({ photo, reasons }) =>
        `${reasons.join(', ') || 'Possible clutter'}. ${formatBytes(
          photo.sizeBytes,
        )}. ${formatDate(photo.takenAt)}`,
      hint: () =>
        'Swipe left to mark for deletion, right to keep. Hold to see the whole photo.',
    },
  },
  checkpoint: {
    Face: CheckpointFace,
    peekable: false,
    accessibility: {
      role: 'text',
      label: card => {
        const { title, message } = checkpointText(card);
        return `${title}. ${message}`;
      },
      hint: card =>
        card.marked.count > 0
          ? 'Swipe left to keep going, right to review.'
          : 'Swipe to keep going.',
    },
  },
};

export function kindOf<C extends DeckCard>(card: C): CardKind<C> {
  // The table's type pairs each kind with its own card.
  return CARD_KINDS[card.kind] as unknown as CardKind<C>;
}
