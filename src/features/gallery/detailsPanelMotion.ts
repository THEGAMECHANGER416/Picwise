import { withSpring } from 'react-native-reanimated';

/**
 * Motion rules for the interactive photo-details panel, shared by the
 * swipe-up (open) and drag-down (close) gestures. Pure worklets.
 *
 * `progress` is 0 (closed) … 1 (open); the panel tracks the finger 1:1.
 */

/** Fraction of the panel height past which a release completes the gesture. */
export const SETTLE_THRESHOLD = 0.35;
/** A flick faster than this (dp/s) completes the gesture regardless of distance. */
export const FLING_VELOCITY = 700;
/** Critically damped: settles fast, no wobble. */
const PANEL_SPRING = { damping: 36, stiffness: 560, mass: 0.6 } as const;

/** Progress for a finger that has moved `translationY` from `startProgress`. */
export function progressForDrag(
  startProgress: number,
  translationY: number,
  panelHeight: number,
): number {
  'worklet';
  if (panelHeight <= 0) {
    return startProgress;
  }
  const next = startProgress - translationY / panelHeight;
  return Math.min(1, Math.max(0, next));
}

/**
 * Whether a released drag should end open. A decisive flick wins; otherwise
 * the panel opens if pulled at least SETTLE_THRESHOLD of the way.
 */
export function shouldEndOpen(progress: number, velocityY: number): boolean {
  'worklet';
  if (velocityY <= -FLING_VELOCITY) {
    return true; // flicked up
  }
  if (velocityY >= FLING_VELOCITY) {
    return false; // flicked down
  }
  return progress >= SETTLE_THRESHOLD;
}

/**
 * Spring towards open (1) or closed (0). Pass the release velocity (dp/s,
 * +down) and panel height so a fling continues at finger speed instead of
 * restarting from rest.
 */
export function settleTo(open: boolean, velocityY = 0, panelHeight = 0) {
  'worklet';
  const velocity = panelHeight > 0 ? -velocityY / panelHeight : 0;
  return withSpring(open ? 1 : 0, { ...PANEL_SPRING, velocity });
}
