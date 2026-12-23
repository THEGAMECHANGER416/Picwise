import {
  formatMonth,
  isMonthKey,
  monthKeyOf,
  monthRange,
} from '@/features/scan/months';

describe('months', () => {
  it('keys a moment by its local calendar month', () => {
    expect(monthKeyOf(new Date(2026, 2, 1, 0, 0, 0).getTime())).toBe('2026-03');
    expect(monthKeyOf(new Date(2026, 2, 31, 23, 59, 59).getTime())).toBe(
      '2026-03',
    );
    expect(monthKeyOf(new Date(2026, 11, 31, 23, 59).getTime())).toBe(
      '2026-12',
    );
  });

  it('gives [start, end) from local midnight to the next 1st', () => {
    const { startMs, endMs } = monthRange('2026-03');
    expect(startMs).toBe(new Date(2026, 2, 1).getTime());
    expect(endMs).toBe(new Date(2026, 3, 1).getTime());
    // Every moment of the month maps back to it, and the bounds are exclusive.
    expect(monthKeyOf(startMs)).toBe('2026-03');
    expect(monthKeyOf(endMs - 1)).toBe('2026-03');
    expect(monthKeyOf(endMs)).toBe('2026-04');
  });

  it('handles a DST change inside the month', () => {
    // Wherever the clocks change in March (e.g. the US on 8 March 2026), the
    // month is shorter or longer by that much: bounds are local midnights,
    // not 31 × 24 h. (Jest can't switch zones per test; this holds in any.)
    const { startMs, endMs } = monthRange('2026-03');
    const shift =
      (new Date(startMs).getTimezoneOffset() -
        new Date(endMs).getTimezoneOffset()) *
      60 *
      1000;
    expect(endMs - startMs).toBe(31 * 24 * 60 * 60 * 1000 - shift);
    expect(new Date(startMs).getHours()).toBe(0);
    expect(new Date(endMs).getHours()).toBe(0);
  });

  it('rolls December over into the next year', () => {
    const { endMs } = monthRange('2025-12');
    expect(endMs).toBe(new Date(2026, 0, 1).getTime());
  });

  it('validates keys', () => {
    expect(isMonthKey('2026-03')).toBe(true);
    expect(isMonthKey('2026-13')).toBe(false);
    expect(isMonthKey('2026-00')).toBe(false);
    expect(isMonthKey('2026-3')).toBe(false);
    expect(isMonthKey(202603)).toBe(false);
    expect(() => monthRange('nope')).toThrow();
  });

  it('formats a month for people', () => {
    expect(formatMonth('2026-03')).toMatch(/2026/);
  });
});
