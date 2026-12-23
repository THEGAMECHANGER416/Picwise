/**
 * Calendar months in the device time zone, keyed "YYYY-MM": the same grouping
 * the native side uses for `getMonthSummaries` (Calendar, default time zone).
 */
export type MonthKey = string;

const MONTH_KEY = /^(\d{4})-(\d{2})$/;

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** The month a moment falls in. */
export function monthKeyOf(epochMs: number): MonthKey {
  const date = new Date(epochMs);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

export function isMonthKey(value: unknown): value is MonthKey {
  if (typeof value !== 'string') {
    return false;
  }
  const match = MONTH_KEY.exec(value);
  return match !== null && Number(match[2]) >= 1 && Number(match[2]) <= 12;
}

function parse(key: MonthKey): { year: number; month: number } {
  const match = MONTH_KEY.exec(key);
  if (!match) {
    throw new Error(`Not a month key: "${key}"`);
  }
  return { year: Number(match[1]), month: Number(match[2]) - 1 };
}

/**
 * [startMs, endMs) of a month, from local midnight on the 1st to local
 * midnight on the next 1st (so DST changes inside the month are handled by
 * Date, not by adding a fixed number of hours).
 */
export function monthRange(key: MonthKey): { startMs: number; endMs: number } {
  const { year, month } = parse(key);
  return {
    startMs: new Date(year, month, 1).getTime(),
    endMs: new Date(year, month + 1, 1).getTime(),
  };
}

const longFormat = new Intl.DateTimeFormat(undefined, {
  month: 'long',
  year: 'numeric',
});
const shortFormat = new Intl.DateTimeFormat(undefined, { month: 'long' });

/** "March 2026". */
export function formatMonth(key: MonthKey): string {
  const { year, month } = parse(key);
  return longFormat.format(new Date(year, month, 1));
}

/** "March" (the year is implied, e.g. in progress text). */
export function formatMonthShort(key: MonthKey): string {
  const { year, month } = parse(key);
  return shortFormat.format(new Date(year, month, 1));
}
