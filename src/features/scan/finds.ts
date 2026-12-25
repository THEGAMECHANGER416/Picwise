import type { Photo } from '@/features/gallery/api/mediaLibrary';

import {
  DAY_MS,
  isClutter,
  isSettled,
  type ScanRecord,
  type ScoredPhoto,
  scoreRecord,
} from './scanRecord';
import {
  type MonthRecords,
  recordOf,
  type ScanResults,
} from './scanResultsStore';

/**
 * What the scan found so far, read from its stored results. Asked again after
 * every scanned photo by several parts of the screen, so each layer is cached
 * by identity: one new result recomputes one stored group, not the library.
 */

/**
 * One object per verdict (scoreRecord returns the same verdict for the same
 * record): an unchanged photo stays the same card across renders.
 */
const scoredCache = new WeakMap<object, ScoredPhoto>();

function scored(record: ScanRecord, now: number): ScoredPhoto | null {
  const verdict = scoreRecord(record, now);
  if (verdict === null) {
    return null;
  }
  let result = scoredCache.get(verdict);
  if (result === undefined) {
    const { probability, reasons } = verdict;
    result = { photo: record.photo, probability, reasons };
    scoredCache.set(verdict, result);
  }
  return result;
}

/**
 * A scanned photo with its verdict, whether or not it is (still) clutter;
 * null when it is gone.
 */
export function scoredPhotoOf(
  results: ScanResults,
  photo: Photo,
  now: number,
): ScoredPhoto | null {
  const record = recordOf(results, photo);
  return record === undefined ? null : scored(record, now);
}

interface GroupSummary {
  day: number;
  checked: number;
  clutter: readonly ScoredPhoto[];
}
const groupCache = new WeakMap<MonthRecords, GroupSummary>();

function summarize(records: MonthRecords, now: number): GroupSummary {
  const day = Math.floor(now / DAY_MS);
  const cached = groupCache.get(records);
  if (cached?.day === day) {
    return cached;
  }
  const clutter: ScoredPhoto[] = [];
  let checked = 0;
  for (const record of Object.values(records)) {
    checked += isSettled(record) ? 1 : 0;
    if (isClutter(scoreRecord(record, now))) {
      clutter.push(scored(record, now)!);
    }
  }
  const summary = { day, checked, clutter };
  groupCache.set(records, summary);
  return summary;
}

/** Photos the AI is done with (scanned, or given up on). */
export function checkedCount(results: ScanResults, now: number): number {
  return Object.values(results).reduce(
    (sum, records) => sum + summarize(records, now).checked,
    0,
  );
}

export interface Finds {
  photos: readonly ScoredPhoto[];
  bytes: number;
}

export interface Decided {
  kept: ReadonlySet<string>;
  marked: ReadonlyMap<string, unknown>;
}

let lastPending: {
  results: ScanResults;
  kept: Decided['kept'];
  marked: Decided['marked'];
  day: number;
  finds: Finds;
} | null = null;

/** The clutter the user hasn't decided on yet. */
export function pendingFinds(
  results: ScanResults,
  { kept, marked }: Decided,
  now: number,
): Finds {
  const day = Math.floor(now / DAY_MS);
  if (
    lastPending !== null &&
    lastPending.results === results &&
    lastPending.kept === kept &&
    lastPending.marked === marked &&
    lastPending.day === day
  ) {
    return lastPending.finds;
  }
  const photos: ScoredPhoto[] = [];
  let bytes = 0;
  for (const records of Object.values(results)) {
    for (const find of summarize(records, now).clutter) {
      const { id, sizeBytes } = find.photo;
      if (!kept.has(id) && !marked.has(id)) {
        photos.push(find);
        bytes += sizeBytes;
      }
    }
  }
  const finds = { photos, bytes };
  lastPending = { results, kept, marked, day, finds };
  return finds;
}
