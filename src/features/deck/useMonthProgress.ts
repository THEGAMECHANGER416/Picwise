import { useMemo } from 'react';

import type { MonthKey } from '@/features/scan/months';
import { useScanStatus } from '@/features/scan/scanEngine';
import { isSettled } from '@/features/scan/scanRecord';
import { useScanResultsStore } from '@/features/scan/scanResultsStore';

export interface MonthProgress {
  /** Photos scanned (or given up on). */
  done: number;
  total: number;
}

/**
 * Scanned / total photos of a month. Re-renders on every result for that
 * month, so use it in the component that shows it, not a whole screen.
 */
export function useMonthProgress(month: MonthKey | null): MonthProgress | null {
  const records = useScanResultsStore(s =>
    month === null ? undefined : s.byMonth[month],
  );
  const total = useScanStatus(
    s => s.months?.find(m => m.month === month)?.count ?? 0,
  );
  const done = useMemo(
    () => Object.values(records ?? {}).filter(r => isSettled(r)).length,
    [records],
  );
  return useMemo(
    () => (month === null ? null : { done, total }),
    [month, done, total],
  );
}
