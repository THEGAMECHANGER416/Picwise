import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import { View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import {
  Easing,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';

import { CachedImage } from '@/components';
import { noteInteraction, setTouching } from '@/features/scan/interactionGate';
import { haptics } from '@/lib/haptics';

import { kindOf } from '../cards/cardKinds';
import type { DeckCard, PhotoCard } from '../cards/deckCard';
import { type SwipeSides, swipeSides } from '../cards/swipeSides';
import {
  type CardMotion,
  clamp,
  COMMIT_FRACTION,
  COMMIT_VELOCITY,
  createMotionPool,
  ENTER_SPRING,
  FLY_OUT_MAX_MS,
  FLY_OUT_MIN_MS,
  FLY_OUT_MIN_SPEED,
  FLY_OUT_WIDTHS,
  GLOW_FADE_MS,
  MOUNTED_CARDS,
  PEEK_DELAY_MS,
  RETURN_SPRING,
  type SwipeDirection,
  type SwipeValues,
  topMotionIndex,
} from '../swipeMotion';
import { SwipeCard } from './SwipeCard';

export interface CardStackHandle {
  /** Swipes the top card away (the action bar's buttons). */
  swipe: (direction: SwipeDirection) => void;
}

export interface CardStackProps {
  cards: readonly DeckCard[];
  width: number;
  height: number;
  values: SwipeValues;
  /** The card that should fly back in (just undone), if any. */
  entering: { id: string; from: SwipeDirection } | null;
  onSwiped: (card: DeckCard, direction: SwipeDirection) => void;
  /** A photo was held: show it whole. */
  onPeek: (card: PhotoCard) => void;
}

/** Cards whose image is decoded ahead of the mounted cards. */
const PRELOAD_AHEAD = 5;

/**
 * The top of the deck, and the one gesture that swipes it.
 *
 * Built for swiping without a pause: the gesture lives here, on the UI
 * thread, and always moves the top card not swiped yet. A swiped card flies
 * out by itself while the next one can already be grabbed. React hears
 * about the swipe at once (to record it), but nothing waits for React. The
 * next card is mounted (and decoded) before it is needed: 3 cards show, a
 * 4th waits invisible behind them.
 *
 * It treats every kind of card alike; how they differ is in cards/.
 *
 * Cards are keyed by id, so a card that moves up stays mounted and only
 * its position changes; a swiped card stays mounted until it is off screen.
 */
export const CardStack = forwardRef<CardStackHandle, CardStackProps>(
  function CardStackView(
    { cards, width, height, values, entering, onSwiped, onPeek },
    ref,
  ) {
    const { glow, tones } = values;
    const threshold = width * COMMIT_FRACTION;
    const [pool] = useState(createMotionPool);
    /** Shown card ids, top first: flying-out ones, then the deck's. */
    const order = useSharedValue<string[]>([]);
    /** Pool index of the card being dragged; -1 when none. */
    const dragging = useSharedValue(-1);
    const grabbed = useSharedValue({ x: 0, y: 0 });
    /** Past the commit distance (for the one-time haptic). */
    const armed = useSharedValue(false);

    /** Swiped cards still flying out (already gone from `cards`). */
    // A ref, not state: it must already hold a swiped card in the render
    // where the deck drops it. The deck is a store (rendered on its own
    // schedule by React); in a frame with the card in neither list, it would
    // be unmounted mid-flight and pop back at the center.
    const leaving = useRef<readonly DeckCard[]>([]);
    const [, rerender] = useReducer((n: number) => n + 1, 0);

    const latest = useRef({ cards, onSwiped, onPeek });
    latest.current = { cards, onSwiped, onPeek };

    // ---------------------------------------------------- motion lending

    /** Card id → pool index, for every card shown. */
    const [lent] = useState(() => new Map<string, number>());
    /** Card id → the sides its motion's traits were set from. */
    const [traitsOf] = useState(() => new Map<string, SwipeSides>());
    const handledEntering = useRef<CardStackProps['entering']>(null);

    /**
     * The pool index for card `id`, lending a free one if it has none. A
     * motion stops being lent only after the commit (see below), so one
     * never moves to a new card while the old one still shows.
     */
    const motionIndex = (id: string): number | undefined => {
      const known = lent.get(id);
      if (known !== undefined) {
        return known;
      }
      const used = new Set(lent.values());
      const index = pool.findIndex((_, i) => !used.has(i));
      if (index < 0) {
        return undefined;
      }
      lent.set(id, index);
      const enter =
        entering !== null &&
        entering !== handledEntering.current &&
        entering.id === id;
      const motion = pool[index]!;
      motion.id.value = id;
      motion.x.value = enter
        ? (entering.from === 'left' ? -1 : 1) * width * 1.2
        : 0;
      motion.y.value = 0;
      motion.gone.value = false;
      motion.returning.value = enter;
      return index;
    };

    const mounted = cards.slice(0, MOUNTED_CARDS);
    const mountedIds = new Set(mounted.map(c => c.id));
    // An undone card that was still flying is back in the deck.
    const flying = leaving.current.filter(c => !mountedIds.has(c.id));
    // Top first.
    const shown: { card: DeckCard; index: number }[] = [];
    for (const card of [...flying, ...mounted]) {
      const index = motionIndex(card.id);
      if (index !== undefined) {
        shown.push({ card, index });
      }
    }
    const shownKey = shown.map(s => s.card.id).join('|');

    useLayoutEffect(() => {
      const ids = shownKey === '' ? [] : shownKey.split('|');
      const live = new Set(ids);
      for (const [id, index] of lent) {
        if (!live.has(id)) {
          lent.delete(id);
          traitsOf.delete(id);
          pool[index]!.id.value = '';
        }
      }
      order.value = ids;
    }, [shownKey, lent, traitsOf, pool, order]);

    // What a side does can change while its card shows (the last marked
    // photo was taken back in Review).
    useLayoutEffect(() => {
      for (const { card, index } of shown) {
        const sides = swipeSides(card);
        if (traitsOf.get(card.id) !== sides) {
          traitsOf.set(card.id, sides);
          pool[index]!.traits.value = {
            tones: { left: sides.left.tone, right: sides.right.tone },
            peekable: kindOf(card).peekable,
          };
        }
      }
    });

    // An undone card flies back in from the side it left (from wherever it
    // is, if it was still flying out).
    useLayoutEffect(() => {
      if (entering === null || entering === handledEntering.current) {
        return;
      }
      handledEntering.current = entering;
      const index = lent.get(entering.id);
      if (index !== undefined) {
        scheduleOnUI(flyBackIn, pool[index]!);
      }
    }, [entering, lent, pool]);

    // ------------------------------------------------------- swiping

    const handleCommitted = useCallback(
      (id: string, direction: SwipeDirection) => {
        const card = latest.current.cards.find(c => c.id === id);
        if (card === undefined) {
          return;
        }
        leaving.current = [...leaving.current.filter(c => c.id !== id), card];
        rerender();
        latest.current.onSwiped(card, direction);
      },
      [],
    );
    const handleLeft = useCallback((id: string) => {
      leaving.current = leaving.current.filter(c => c.id !== id);
      rerender();
    }, []);
    const handlePeek = useCallback((id: string) => {
      const card = latest.current.cards.find(c => c.id === id);
      if (card?.kind === 'photo') {
        latest.current.onPeek(card);
      }
    }, []);

    const { gesture, swipeTop } = useMemo(() => {
      const flyOut = (
        index: number,
        direction: SwipeDirection,
        velocity: number,
      ) => {
        'worklet';
        const motion = pool[index]!;
        const id = motion.id.value;
        motion.gone.value = true;
        motion.returning.value = false;
        const sign = direction === 'left' ? -1 : 1;
        const target = sign * width * FLY_OUT_WIDTHS;
        const distance = Math.abs(target - motion.x.value);
        const speed = Math.max(Math.abs(velocity), FLY_OUT_MIN_SPEED);
        const duration = clamp(
          (distance / speed) * 1000,
          FLY_OUT_MIN_MS,
          FLY_OUT_MAX_MS,
        );
        tones.value = motion.traits.value.tones;
        glow.value = withTiming(0, { duration: GLOW_FADE_MS });
        motion.y.value = withTiming(motion.y.value - 24, { duration });
        motion.x.value = withTiming(
          target,
          { duration, easing: Easing.out(Easing.quad) },
          // Also when cut short by an undo: then it is back in the deck.
          () => scheduleOnRN(handleLeft, id),
        );
        scheduleOnRN(handleCommitted, id, direction);
      };

      const swipeTopCard = (direction: SwipeDirection) => {
        'worklet';
        const index = topMotionIndex(pool, order.value);
        // Never the card under the finger.
        if (index >= 0 && index !== dragging.value) {
          flyOut(index, direction, 0);
        }
      };

      const pan = Gesture.Pan()
        .activeOffsetX([-10, 10])
        .activeOffsetY([-16, 16])
        // The scan holds its next step while a finger is on the deck.
        .onBegin(() => {
          scheduleOnRN(setTouching, true);
        })
        .onStart(() => {
          const index = topMotionIndex(pool, order.value);
          dragging.value = index;
          if (index >= 0) {
            // Caught mid-spring (or mid-return): carry on from there.
            const motion = pool[index]!;
            motion.returning.value = false;
            tones.value = motion.traits.value.tones;
            grabbed.value = { x: motion.x.value, y: motion.y.value };
          }
        })
        .onUpdate(event => {
          const index = dragging.value;
          if (index < 0 || pool[index]!.gone.value) {
            return;
          }
          const motion = pool[index]!;
          motion.x.value = grabbed.value.x + event.translationX;
          motion.y.value = grabbed.value.y + event.translationY * 0.4;
          glow.value = clamp(motion.x.value / threshold, -1, 1);
          const nowArmed = Math.abs(motion.x.value) > threshold;
          if (nowArmed !== armed.value) {
            armed.value = nowArmed;
            scheduleOnRN(haptics.selection);
          }
        })
        .onEnd(event => {
          const index = dragging.value;
          if (index < 0 || pool[index]!.gone.value) {
            return;
          }
          const motion = pool[index]!;
          const x = motion.x.value;
          const flick =
            Math.abs(event.velocityX) > COMMIT_VELOCITY &&
            Math.abs(event.velocityX) > Math.abs(event.velocityY);
          // A flick decides the direction even against the drag.
          const direction: SwipeDirection = flick
            ? event.velocityX < 0
              ? 'left'
              : 'right'
            : x < 0
            ? 'left'
            : 'right';
          if (flick || Math.abs(x) > threshold) {
            scheduleOnRN(haptics.light);
            flyOut(index, direction, event.velocityX);
          } else {
            motion.x.value = withSpring(0, {
              ...RETURN_SPRING,
              velocity: event.velocityX,
            });
            motion.y.value = withSpring(0, RETURN_SPRING);
            // The same spring, scaled: the glow follows the card home.
            glow.value = withSpring(0, {
              ...RETURN_SPRING,
              velocity: event.velocityX / threshold,
            });
          }
        })
        .onFinalize(() => {
          dragging.value = -1;
          armed.value = false;
          scheduleOnRN(setTouching, false);
        });

      const peek = Gesture.LongPress()
        .minDuration(PEEK_DELAY_MS)
        .maxDistance(12)
        // Out of the race at once on a card without a peek: winning it
        // would cancel the drag of a finger that rested first.
        .onTouchesDown((_event, manager) => {
          const index = topMotionIndex(pool, order.value);
          if (index < 0 || !pool[index]!.traits.value.peekable) {
            manager.fail();
          }
        })
        .onStart(() => {
          const index = topMotionIndex(pool, order.value);
          if (index >= 0) {
            scheduleOnRN(haptics.longPress);
            scheduleOnRN(handlePeek, pool[index]!.id.value);
          }
        });

      return { gesture: Gesture.Race(pan, peek), swipeTop: swipeTopCard };
    }, [
      pool,
      order,
      dragging,
      grabbed,
      armed,
      glow,
      tones,
      width,
      threshold,
      handleCommitted,
      handleLeft,
      handlePeek,
    ]);

    // Buttons and accessibility actions: the same exit as a flick.
    const swipe = useCallback(
      (direction: SwipeDirection) => {
        haptics.light();
        noteInteraction();
        scheduleOnUI(swipeTop, direction);
      },
      [swipeTop],
    );
    useImperativeHandle(ref, () => ({ swipe }), [swipe]);

    const preloadKey = cards
      .slice(MOUNTED_CARDS, MOUNTED_CARDS + PRELOAD_AHEAD)
      .map(c => kindOf(c).preloadUri?.(c))
      .filter(uri => uri !== undefined)
      .join('|');
    useEffect(() => {
      if (preloadKey) {
        CachedImage.preload(preloadKey.split('|').map(uri => ({ uri })));
      }
    }, [preloadKey]);

    const topId = mounted[0]?.id;
    return (
      <GestureDetector gesture={gesture}>
        <View
          style={styles.root}
          collapsable={false}
          // With no card left (only some still flying out), touches reach
          // what is shown under the stack.
          pointerEvents={mounted.length > 0 ? 'auto' : 'none'}
        >
          {/* Bottom card first: later siblings draw on top. */}
          {[...shown].reverse().map(({ card, index }) => (
            <SwipeCard
              key={card.id}
              card={card}
              motion={pool[index]!}
              pool={pool}
              order={order}
              width={width}
              height={height}
              isTop={card.id === topId}
              onAccessibilitySwipe={swipe}
            />
          ))}
        </View>
      </GestureDetector>
    );
  },
);

/** An undone card's way back: from where it is to the top of the deck. */
function flyBackIn(motion: CardMotion) {
  'worklet';
  motion.gone.value = false;
  motion.returning.value = true;
  motion.y.value = withSpring(0, ENTER_SPRING);
  motion.x.value = withSpring(0, ENTER_SPRING, finished => {
    if (finished) {
      motion.returning.value = false;
    }
  });
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, alignItems: 'center' },
});
