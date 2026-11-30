import {
  FLING_VELOCITY,
  progressForDrag,
  SETTLE_THRESHOLD,
  shouldEndOpen,
} from '@/features/gallery/detailsPanelMotion';

describe('progressForDrag', () => {
  it('tracks the finger 1:1 against the panel height', () => {
    expect(progressForDrag(0, -100, 400)).toBeCloseTo(0.25);
    expect(progressForDrag(1, 200, 400)).toBeCloseTo(0.5);
  });

  it('clamps to 0…1', () => {
    expect(progressForDrag(0, -1000, 400)).toBe(1);
    expect(progressForDrag(0, 50, 400)).toBe(0);
    expect(progressForDrag(1, -50, 400)).toBe(1);
  });

  it('holds still until the panel has been measured', () => {
    expect(progressForDrag(0, -100, 0)).toBe(0);
  });
});

describe('shouldEndOpen', () => {
  it('settles by distance for slow releases', () => {
    expect(shouldEndOpen(SETTLE_THRESHOLD, 0)).toBe(true);
    expect(shouldEndOpen(SETTLE_THRESHOLD - 0.01, 0)).toBe(false);
  });

  it('lets a decisive flick win over distance', () => {
    expect(shouldEndOpen(0.05, -FLING_VELOCITY)).toBe(true);
    expect(shouldEndOpen(0.95, FLING_VELOCITY)).toBe(false);
  });
});
