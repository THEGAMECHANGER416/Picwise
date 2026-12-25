import { isMonthKey, monthKeyOf } from '@/features/scan/months';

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

  it('validates keys', () => {
    expect(isMonthKey('2026-03')).toBe(true);
    expect(isMonthKey('2026-13')).toBe(false);
    expect(isMonthKey('2026-00')).toBe(false);
    expect(isMonthKey('2026-3')).toBe(false);
    expect(isMonthKey(202603)).toBe(false);
  });
});
