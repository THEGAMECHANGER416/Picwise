import { makeMutable, type SharedValue } from 'react-native-reanimated';

/**
 * Shared numbers and state of the swipe deck. Everything moves on the UI
 * thread; these are the only values the cards, the edge glow and the action
 * bar share.
 */

// Helpers first: the worklet compiler turns functions into constants, so
// a worklet can only use the ones defined above it.
export function lerp(from: number, to: number, t: number): number {
  'worklet';
  return from + (to - from) * t;
}

export function clamp(value: number, min: number, max: number): number {
  'worklet';
  return Math.min(max, Math.max(min, value));
}

/** Corner radius of the cards, and of what takes their place. */
export const CARD_RADIUS = 28;

/** Past this share of the card width, a release commits the swipe. */
export const COMMIT_FRACTION = 0.24;
/** A flick faster than this (px/s) commits regardless of distance. */
export const COMMIT_VELOCITY = 600;
/**
 * Where a released card goes; null: back to the middle. `completed` is false
 * when Android took the touch away (its back gesture, a dialog): the user
 * didn't let go, so nothing is decided.
 */
export function releaseDirection(
  x: number,
  velocityX: number,
  velocityY: number,
  threshold: number,
  completed: boolean,
): 'left' | 'right' | null {
  'worklet';
  if (!completed) {
    return null;
  }
  // A flick decides the direction even against the drag.
  if (
    Math.abs(velocityX) > COMMIT_VELOCITY &&
    Math.abs(velocityX) > Math.abs(velocityY)
  ) {
    return velocityX < 0 ? 'left' : 'right';
  }
  if (Math.abs(x) > threshold) {
    return x < 0 ? 'left' : 'right';
  }
  return null;
}
/** Max tilt at a full commit distance, in degrees. */
export const MAX_ROTATION = 11;
/** How far past the screen edge a card flies (in card widths). */
export const FLY_OUT_WIDTHS = 1.5;
/**
 * Fly-out duration bounds (ms): fast flicks leave faster, but never too fast
 * to see. The next card can be swiped meanwhile, so this costs no time.
 */
export const FLY_OUT_MIN_MS = 260;
export const FLY_OUT_MAX_MS = 420;
/** Slowest fly-out speed (px/s), for a slow drag or a button. */
export const FLY_OUT_MIN_SPEED = 1_600;
/** The glow fades a bit before the card is gone. */
export const GLOW_FADE_MS = 240;
/** Long-press to peek at the whole photo. */
export const PEEK_DELAY_MS = 320;

/** Spring back to the centre: quick, no wobble. */
export const RETURN_SPRING = { damping: 24, stiffness: 320, mass: 0.7 };
/** An undone card flying back in. */
export const ENTER_SPRING = { damping: 22, stiffness: 220, mass: 0.8 };

/**
 * Rest position of the cards: [top, 2nd, 3rd, waiting]. Scaled from the
 * bottom edge (SwipeCard), so translateY is exactly how far each peeks out
 * below. The last one is invisible: its photo is already decoded when it
 * fades in as the top card leaves, so nothing pops in.
 */
export const STACK_LAYOUT = [
  { scale: 1, translateY: 0, opacity: 1 },
  { scale: 0.94, translateY: 14, opacity: 1 },
  { scale: 0.88, translateY: 28, opacity: 0.6 },
  { scale: 0.82, translateY: 42, opacity: 0 },
] as const;

/** Cards mounted from the deck at once (the rest are only data). */
export const MOUNTED_CARDS = STACK_LAYOUT.length;
const LAST_SLOT = STACK_LAYOUT.length - 1;

/**
 * Motion slots: the mounted cards plus room for cards still flying out
 * while the next ones are swiped (a fly-out lasts under 0.3 s).
 */
export const POOL_SIZE = MOUNTED_CARDS + 4;

export type SwipeDirection = 'left' | 'right';

/** The colours a side can have (cards/swipeSides.ts maps them to the theme). */
export const SWIPE_TONES = ['danger', 'success', 'brand'] as const;
export type SwipeTone = (typeof SWIPE_TONES)[number];
export type SideTones = Readonly<Record<SwipeDirection, SwipeTone>>;

/** What the gesture must know about a card, on the UI thread. */
export interface CardTraits {
  tones: SideTones;
  /** Holding it opens the peek. */
  peekable: boolean;
}

const PHOTO_TRAITS: CardTraits = {
  tones: { left: 'danger', right: 'success' },
  peekable: true,
};

/** Shared with the edge glow and the action bar. */
export interface SwipeValues {
  /**
   * The dragged card's progress, -1 (fully left) … 1 (fully right), clamped
   * at the commit distance; fades out on commit.
   */
  glow: SharedValue<number>;
  /** The side colours of the card `glow` belongs to. */
  tones: SharedValue<SideTones>;
}

/**
 * One card's motion, on the UI thread. The stack owns a fixed pool of
 * these and lends one to each card it shows, so its single gesture can move
 * whichever card is on top without waiting for React.
 */
export interface CardMotion {
  /** Id of the card using it; '' when free. */
  id: SharedValue<string>;
  x: SharedValue<number>;
  y: SharedValue<number>;
  /** Swiped: flying out (or out). Never the top card again. */
  gone: SharedValue<boolean>;
  /** Flying back in after an undo: no glow or stamp (it isn't being judged). */
  returning: SharedValue<boolean>;
  traits: SharedValue<CardTraits>;
}

export function createMotionPool(size: number = POOL_SIZE): CardMotion[] {
  return Array.from({ length: size }, () => ({
    id: makeMutable(''),
    x: makeMutable(0),
    y: makeMutable(0),
    gone: makeMutable(false),
    returning: makeMutable(false),
    traits: makeMutable(PHOTO_TRAITS),
  }));
}

/** The motion lent to card `id`, or null. */
export function findMotion(
  pool: readonly CardMotion[],
  id: string,
): CardMotion | null {
  'worklet';
  for (let i = 0; i < pool.length; i++) {
    if (pool[i]!.id.value === id) {
      return pool[i]!;
    }
  }
  return null;
}

/**
 * Index in `pool` of the card to drag: the first in `order` (top first)
 * not swiped yet; -1 when none.
 */
export function topMotionIndex(
  pool: readonly CardMotion[],
  order: readonly string[],
): number {
  'worklet';
  for (let o = 0; o < order.length; o++) {
    for (let i = 0; i < pool.length; i++) {
      const motion = pool[i]!;
      if (motion.id.value === order[o]) {
        if (!motion.gone.value) {
          return i;
        }
        break;
      }
    }
  }
  return -1;
}

/**
 * Where card `id` sits in the stack, 0 (top) … LAST_SLOT, continuous: each
 * card above it lifts it by how far that card has been dragged away (fully
 * at the commit distance). So the cards behind rise smoothly with the drag
 * and settle where they belong once the cards above are gone.
 */
export function stackSlot(
  pool: readonly CardMotion[],
  order: readonly string[],
  id: string,
  threshold: number,
): number {
  'worklet';
  const index = order.indexOf(id);
  if (index < 0) {
    return LAST_SLOT;
  }
  let lift = 0;
  for (let i = 0; i < index; i++) {
    const above = findMotion(pool, order[i]!);
    if (above !== null) {
      lift += clamp(Math.abs(above.x.value) / threshold, 0, 1);
    }
  }
  return clamp(index - lift, 0, LAST_SLOT);
}

/** STACK_LAYOUT between slots. */
export function layoutAt(slot: number): {
  scale: number;
  translateY: number;
  opacity: number;
} {
  'worklet';
  const from = Math.floor(slot);
  const to = Math.min(from + 1, LAST_SLOT);
  const t = slot - from;
  const a = STACK_LAYOUT[from]!;
  const b = STACK_LAYOUT[to]!;
  return {
    scale: lerp(a.scale, b.scale, t),
    translateY: lerp(a.translateY, b.translateY, t),
    opacity: lerp(a.opacity, b.opacity, t),
  };
}
