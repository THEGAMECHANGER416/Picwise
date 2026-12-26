/**
 * Pure math of the peek (PeekOverlay): the swipe card growing into the whole
 * photo. Unit-tested; runs on the UI thread.
 */

export interface PeekFrame {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PeekLayout {
  /** Of the clipping window, relative to the full screen. */
  translateX: number;
  translateY: number;
  scaleX: number;
  scaleY: number;
  /** Undo the window's stretch for the photo, and zoom it. */
  photoScaleX: number;
  photoScaleY: number;
}

/**
 * How much the photo, fitted to the screen, must be scaled to cover the card
 * the way the card shows it.
 */
export function coverScale(
  photo: { width: number; height: number },
  card: PeekFrame,
  screen: { width: number; height: number },
): number {
  'worklet';
  // Unknown size: assume it fills the screen.
  const aspect =
    photo.width > 0 && photo.height > 0
      ? photo.width / photo.height
      : screen.width / screen.height;
  const width = Math.min(screen.width, screen.height * aspect);
  const height = width / aspect;
  return Math.max(card.width / width, card.height / height);
}

/**
 * At `progress` 0 the window sits exactly on the card, at 1 it is the whole
 * screen. Transforms only (no layout), so it stays smooth.
 */
export function peekLayout(
  progress: number,
  card: PeekFrame,
  screen: { width: number; height: number },
  cover: number,
): PeekLayout {
  'worklet';
  const mix = (from: number, to: number) => from + (to - from) * progress;
  const scaleX = mix(card.width, screen.width) / screen.width;
  const scaleY = mix(card.height, screen.height) / screen.height;
  const zoom = mix(cover, 1);
  return {
    translateX: mix(card.x + card.width / 2 - screen.width / 2, 0),
    translateY: mix(card.y + card.height / 2 - screen.height / 2, 0),
    scaleX,
    scaleY,
    photoScaleX: zoom / scaleX,
    photoScaleY: zoom / scaleY,
  };
}
