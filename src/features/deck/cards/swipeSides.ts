import {
  Check,
  Layers,
  ListChecks,
  type LucideIcon,
  X,
} from '@/components/icons';
import type { ColorTokens } from '@/theme';

import type { SwipeDirection, SwipeTone } from '../swipeMotion';
import type { DeckCard } from './deckCard';

/** What swiping a card to one side does, and how that side looks. */
export interface SwipeSide {
  readonly action: 'delete' | 'keep' | 'continue' | 'review';
  /** For the button and screen readers. */
  readonly label: string;
  /** Stamped on the card as it nears the commit distance. */
  readonly stamp: string;
  readonly icon: LucideIcon;
  /** Colours the glow, the stamp and the button. */
  readonly tone: SwipeTone;
}

export type SwipeSides = Readonly<Record<SwipeDirection, SwipeSide>>;

/** Theme colours of each tone. */
export const TONE_COLORS = {
  danger: { fill: 'danger', ink: 'onMedia', text: 'dangerText' },
  success: { fill: 'success', ink: 'onMedia', text: 'success' },
  brand: { fill: 'primary', ink: 'onPrimary', text: 'primaryText' },
} as const satisfies Record<
  SwipeTone,
  Record<'fill' | 'ink' | 'text', keyof ColorTokens>
>;

// Constants, compared by identity: equal sides must be the same object.
export const PHOTO_SIDES: SwipeSides = {
  left: {
    action: 'delete',
    label: 'Mark for deletion',
    stamp: 'DELETE',
    icon: X,
    tone: 'danger',
  },
  right: {
    action: 'keep',
    label: 'Keep',
    stamp: 'KEEP',
    icon: Check,
    tone: 'success',
  },
};

const CONTINUE: SwipeSide = {
  action: 'continue',
  label: 'Keep going',
  stamp: 'KEEP GOING',
  icon: Layers,
  tone: 'success',
};
const REVIEW: SwipeSide = {
  action: 'review',
  label: 'Review',
  stamp: 'REVIEW',
  icon: ListChecks,
  tone: 'brand',
};
const CHECKPOINT_SIDES: SwipeSides = { left: CONTINUE, right: REVIEW };
/** Nothing is marked: there is nothing to review. */
const EMPTY_CHECKPOINT_SIDES: SwipeSides = { left: CONTINUE, right: CONTINUE };

export function swipeSides(card: DeckCard): SwipeSides {
  switch (card.kind) {
    case 'photo':
      return PHOTO_SIDES;
    case 'checkpoint':
      return card.marked.count > 0 ? CHECKPOINT_SIDES : EMPTY_CHECKPOINT_SIDES;
  }
}
