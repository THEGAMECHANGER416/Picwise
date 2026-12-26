/**
 * Calendar months in the device time zone, keyed "YYYY-MM". Only how scan
 * results are grouped on disk (scanResultsStore): people never see them.
 */
export type MonthKey = string;

const MONTH_KEY = /^(\d{4})-(\d{2})$/;

/** The month a moment falls in. */
export function monthKeyOf(epochMs: number): MonthKey {
  const date = new Date(epochMs);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${date.getFullYear()}-${month}`;
}

export function isMonthKey(value: unknown): value is MonthKey {
  if (typeof value !== 'string') {
    return false;
  }
  const match = MONTH_KEY.exec(value);
  return match !== null && Number(match[2]) >= 1 && Number(match[2]) <= 12;
}
