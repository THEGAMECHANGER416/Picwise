import { clutterConfig } from '@/config/clutterConfig';

/**
 * Lets the background scan step aside while the user is swiping.
 *
 * Even off the UI's cores, a model step competes with the GPU and the memory
 * bus for the few hundred milliseconds it runs. So the scan doesn't start
 * one while a finger is on a card, or right after (the card is still flying
 * out and the next one moving up). A step already running finishes; this
 * only decides when the next one starts.
 */

/**
 * quietAfterSwipeMs: after the last touch, until the fly-out and the next card
 * have settled. maxQuietWaitMs: a limit, in case a touch end got lost.
 */
const { quietAfterSwipeMs: QUIET_MS, maxQuietWaitMs: MAX_WAIT_MS } =
  clutterConfig.scan;

let touching = false;
let lastActivityAt = 0;
let waiters: (() => void)[] = [];
/** When the oldest waiter started waiting. */
let waitingSince = 0;
let timer: ReturnType<typeof setTimeout> | null = null;

function quietFor(now: number): number {
  return touching ? 0 : now - lastActivityAt;
}

function check() {
  timer = null;
  if (waiters.length === 0) {
    return;
  }
  const now = Date.now();
  const quiet = quietFor(now);
  const waited = now - waitingSince;
  if (quiet >= QUIET_MS || waited >= MAX_WAIT_MS) {
    const done = waiters;
    waiters = [];
    done.forEach(resolve => resolve());
    return;
  }
  const untilQuiet = touching ? QUIET_MS : QUIET_MS - quiet;
  timer = setTimeout(check, Math.min(untilQuiet, MAX_WAIT_MS - waited));
}

/** A finger went down on (true) or up from (false) the card. */
export function setTouching(down: boolean): void {
  touching = down;
  lastActivityAt = Date.now();
}

/** A tap that starts a card animation (a button, undo). */
export function noteInteraction(): void {
  lastActivityAt = Date.now();
}

/** Resolves once nobody is swiping (at once when idle). */
export function whenInteractionIdle(): Promise<void> {
  if (quietFor(Date.now()) >= QUIET_MS) {
    return Promise.resolve();
  }
  return new Promise<void>(resolve => {
    if (waiters.length === 0) {
      waitingSince = Date.now();
    }
    waiters.push(resolve);
    if (timer === null) {
      check();
    }
  });
}

/** Test-only. */
export function resetInteractionGateForTests(): void {
  touching = false;
  lastActivityAt = 0;
  waiters = [];
  waitingSince = 0;
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
}
