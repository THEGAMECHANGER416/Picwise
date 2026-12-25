import {
  type CardMotion,
  layoutAt,
  releaseDirection,
  STACK_LAYOUT,
  stackSlot,
  topMotionIndex,
} from '@/features/deck/swipeMotion';

const value = <T>(v: T) => ({ value: v });

function motion(id: string, x = 0, gone = false): CardMotion {
  return {
    id: value(id),
    x: value(x),
    y: value(0),
    gone: value(gone),
    returning: value(false),
    traits: value(null),
  } as unknown as CardMotion;
}

const THRESHOLD = 100;

describe('topMotionIndex', () => {
  it('skips swiped cards still flying out', () => {
    // Pool order differs from the stack order on purpose.
    const pool = [motion('b'), motion('a', 400, true), motion('c')];
    expect(topMotionIndex(pool, ['a', 'b', 'c'])).toBe(0);
  });

  it('is -1 when every shown card is swiped', () => {
    const pool = [motion('a', 400, true), motion('')];
    expect(topMotionIndex(pool, ['a'])).toBe(-1);
    expect(topMotionIndex(pool, [])).toBe(-1);
  });
});

describe('stackSlot', () => {
  it('rises with the drag of the card above', () => {
    const pool = [motion('a', 50), motion('b'), motion('c')];
    const order = ['a', 'b', 'c'];
    expect(stackSlot(pool, order, 'a', THRESHOLD)).toBe(0);
    expect(stackSlot(pool, order, 'b', THRESHOLD)).toBe(0.5);
    expect(stackSlot(pool, order, 'c', THRESHOLD)).toBe(1.5);
  });

  it('counts a card flying out as gone: no jump when React catches up', () => {
    // Just swiped, React not told yet: 'a' still first in the order.
    const before = stackSlot(
      [motion('a', 300, true), motion('b')],
      ['a', 'b'],
      'b',
      THRESHOLD,
    );
    // Later: 'a' is out of the stack.
    const after = stackSlot([motion('b')], ['b'], 'b', THRESHOLD);
    expect(before).toBe(0);
    expect(after).toBe(0);
  });

  it('puts unknown cards in the hidden slot', () => {
    expect(stackSlot([], [], 'x', THRESHOLD)).toBe(STACK_LAYOUT.length - 1);
  });
});

describe('layoutAt', () => {
  it('interpolates between slots', () => {
    expect(layoutAt(0)).toEqual(STACK_LAYOUT[0]);
    const half = layoutAt(2.5);
    expect(half.opacity).toBeCloseTo(0.3);
    expect(half.translateY).toBeCloseTo(35);
    expect(layoutAt(STACK_LAYOUT.length - 1).opacity).toBe(0);
  });
});

describe('releaseDirection', () => {
  it('commits past the threshold or on a flick', () => {
    expect(releaseDirection(120, 0, 0, THRESHOLD, true)).toBe('right');
    expect(releaseDirection(-120, 0, 0, THRESHOLD, true)).toBe('left');
    expect(releaseDirection(20, 2000, 0, THRESHOLD, true)).toBe('right');
    expect(releaseDirection(50, -2000, 0, THRESHOLD, true)).toBe('left');
    expect(releaseDirection(20, 0, 0, THRESHOLD, true)).toBeNull();
    expect(releaseDirection(20, 2000, 3000, THRESHOLD, true)).toBeNull();
  });

  it('decides nothing when Android took the touch away', () => {
    expect(releaseDirection(20, 2000, 0, THRESHOLD, false)).toBeNull();
    expect(releaseDirection(-150, 0, 0, THRESHOLD, false)).toBeNull();
  });
});
