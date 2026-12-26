import { clutterConfig } from '@/config/clutterConfig';
import { createAheadGuard } from '@/features/scan/scanAhead';

const { pauseAfterChecked, pauseWithReady } = clutterConfig.onBattery;
const BATCH = clutterConfig.batch.size;

function guardAfter(checked: number) {
  const guard = createAheadGuard();
  for (let i = 0; i < checked; i++) {
    guard.photoChecked();
  }
  return guard;
}

describe('a break after many photos on battery', () => {
  it('starts at the limit, however few are ready to swipe', () => {
    expect(guardAfter(pauseAfterChecked - 1).blocker(3, true)).toBeNull();
    expect(guardAfter(pauseAfterChecked).blocker(3, true)).toBe(
      'enough-checked',
    );
    expect(guardAfter(pauseAfterChecked).blocker(0, true)).toBe(
      'enough-checked',
    );
  });

  it('ends once a batch is swiped, and counts from zero again', () => {
    const guard = guardAfter(pauseAfterChecked);
    guard.photosSwiped(BATCH - 1);
    expect(guard.blocker(30, true)).toBe('enough-checked');
    guard.photosSwiped(1);
    expect(guard.blocker(30, true)).toBeNull();
    for (let i = 0; i < pauseAfterChecked; i++) {
      guard.photoChecked();
    }
    expect(guard.blocker(30, true)).toBe('enough-checked');
  });

  it('ends early when everything found is swiped', () => {
    const guard = guardAfter(pauseAfterChecked);
    guard.photosSwiped(3);
    expect(guard.blocker(1, true)).toBe('enough-checked');
    expect(guard.blocker(0, true)).toBeNull();
  });

  it('never comes to someone who keeps swiping, or while plugged in', () => {
    const swiping = guardAfter(pauseAfterChecked);
    swiping.photosSwiped(BATCH);
    expect(swiping.blocker(30, true)).toBeNull();

    const plugged = guardAfter(pauseAfterChecked);
    expect(plugged.blocker(30, false)).toBeNull();
    expect(plugged.blocker(30, true)).toBeNull(); // unplugged: a fresh start
  });

  it('"Scan anyway" holds until plugged in, for that pause only', () => {
    const guard = guardAfter(pauseAfterChecked);
    guard.override('enough-checked');
    expect(guard.blocker(3, true)).toBeNull();
    expect(guard.blocker(pauseWithReady, true)).toBe('enough-ready');
    guard.blocker(3, false);
    for (let i = 0; i < pauseAfterChecked; i++) {
      guard.photoChecked();
    }
    expect(guard.blocker(3, true)).toBe('enough-checked');
  });
});
