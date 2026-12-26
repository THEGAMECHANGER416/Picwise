import { clutterConfig } from '@/config/clutterConfig';
import {
  noteInteraction,
  resetInteractionGateForTests,
  setTouching,
  whenInteractionIdle,
} from '@/features/scan/interactionGate';

const { quietAfterSwipeMs: QUIET_MS, maxQuietWaitMs: MAX_WAIT_MS } =
  clutterConfig.scan;

describe('interaction gate', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: 1_000_000 });
    resetInteractionGateForTests();
  });
  afterEach(() => {
    resetInteractionGateForTests();
    jest.useRealTimers();
  });

  const settled = async (promise: Promise<void>) => {
    let done = false;
    promise.then(() => (done = true));
    await Promise.resolve();
    await Promise.resolve();
    return done;
  };

  it('lets the scan go at once when nobody is swiping', async () => {
    expect(await settled(whenInteractionIdle())).toBe(true);
  });

  it('waits while a finger is down, then for the card to settle', async () => {
    setTouching(true);
    const wait = whenInteractionIdle();
    jest.advanceTimersByTime(2_000);
    expect(await settled(wait)).toBe(false);

    setTouching(false);
    jest.advanceTimersByTime(QUIET_MS - 50);
    expect(await settled(wait)).toBe(false);
    jest.advanceTimersByTime(QUIET_MS);
    expect(await settled(wait)).toBe(true);
  });

  it('waits after a button swipe too', async () => {
    noteInteraction();
    const wait = whenInteractionIdle();
    expect(await settled(wait)).toBe(false);
    jest.advanceTimersByTime(QUIET_MS);
    expect(await settled(wait)).toBe(true);
  });

  it('never waits forever on a lost touch end', async () => {
    setTouching(true);
    const wait = whenInteractionIdle();
    jest.advanceTimersByTime(MAX_WAIT_MS);
    expect(await settled(wait)).toBe(true);
  });
});
