import { AppState } from 'react-native';
import { create } from 'zustand';

import type { Photo } from '@/features/gallery/api/mediaLibrary';
import { logger } from '@/lib/logger';
import { storage } from '@/lib/storage';

import { isMonthKey, type MonthKey, monthKeyOf } from './months';
import {
  ANALYSIS_VERSION,
  sanitizeRecord,
  type ScanRecord,
} from './scanRecord';

/**
 * Every photo the background scan has looked at, grouped by month and
 * persisted to MMKV: one key per month, so saving a result rewrites one
 * month, not the whole library. Writes are batched (WRITE_DELAY_MS) and
 * flushed when the app is backgrounded.
 *
 * Records are replaced, never mutated: a month's object changes identity
 * whenever one of its records does, so selectors stay cheap.
 */

export type MonthRecords = Readonly<Record<string, ScanRecord>>;

const INDEX_KEY = 'scan.months';
const monthStorageKey = (month: MonthKey) => `scan.month.${month}`;

/**
 * Batches the results of a few photos into one write: each one serializes
 * the whole month on the JS thread, which also runs the swipes' callbacks.
 * Flushed when the app goes to the background; a crash loses a few seconds
 * of results at most (they're simply scanned again).
 */
export const WRITE_DELAY_MS = 5_000;

interface ScanResultsState {
  byMonth: Readonly<Record<MonthKey, MonthRecords>>;
  /** Stores an analysis (or a failure) for a photo. */
  put: (record: ScanRecord) => void;
  /** Counts one more failed attempt for a photo. */
  fail: (photo: Photo) => void;
  /**
   * Forgets records of photos no longer in a month (deleted, or moved to
   * another date). `ids` is the month's complete current list.
   */
  retain: (month: MonthKey, ids: ReadonlySet<string>) => void;
  /** Forgets records of these photos, in any month (they were deleted). */
  remove: (ids: ReadonlySet<string>) => void;
  /** Forgets everything (dev tooling). */
  clear: () => void;
}

// ---------------------------------------------------------- persistence

function readJson(key: string): unknown {
  try {
    const raw = storage.getString(key);
    return raw === undefined ? undefined : JSON.parse(raw);
  } catch (error) {
    logger.warn('Scan results unreadable, starting over', { key, error });
    return undefined;
  }
}

/** Exported for tests. */
export function loadAll(): Record<MonthKey, MonthRecords> {
  const index = readJson(INDEX_KEY);
  const out: Record<MonthKey, MonthRecords> = {};
  if (!Array.isArray(index)) {
    return out;
  }
  for (const month of index) {
    if (!isMonthKey(month)) {
      continue;
    }
    const raw = readJson(monthStorageKey(month));
    if (raw === null || typeof raw !== 'object') {
      continue;
    }
    const records: Record<string, ScanRecord> = {};
    for (const value of Object.values(raw as Record<string, unknown>)) {
      const record = sanitizeRecord(value);
      // Old analysis versions are dropped on load: they get scanned again.
      if (record !== null && record.version === ANALYSIS_VERSION) {
        records[record.photo.id] = record;
      }
    }
    out[month] = records;
  }
  return out;
}

const dirty = new Set<MonthKey>();
let writeTimer: ReturnType<typeof setTimeout> | null = null;

/** Writes the months changed since the last flush. */
export function flushScanResults(): void {
  if (writeTimer !== null) {
    clearTimeout(writeTimer);
    writeTimer = null;
  }
  if (dirty.size === 0) {
    return;
  }
  const { byMonth } = useScanResultsStore.getState();
  try {
    for (const month of dirty) {
      const records = byMonth[month];
      if (records === undefined || Object.keys(records).length === 0) {
        storage.remove(monthStorageKey(month));
      } else {
        storage.set(monthStorageKey(month), JSON.stringify(records));
      }
    }
    storage.set(
      INDEX_KEY,
      JSON.stringify(
        Object.keys(byMonth).filter(
          m => Object.keys(byMonth[m] ?? {}).length > 0,
        ),
      ),
    );
  } catch (error) {
    logger.warn('Saving scan results failed', { error });
  }
  dirty.clear();
}

function markDirty(month: MonthKey) {
  dirty.add(month);
  if (writeTimer === null) {
    writeTimer = setTimeout(flushScanResults, WRITE_DELAY_MS);
  }
}

let appStateSubscribed = false;
function subscribeToBackground() {
  if (appStateSubscribed) {
    return;
  }
  appStateSubscribed = true;
  // The process may be killed any time after this.
  AppState.addEventListener('change', state => {
    if (state !== 'active') {
      flushScanResults();
    }
  });
}

// ---------------------------------------------------------------- store

export const useScanResultsStore = create<ScanResultsState>()((set, get) => {
  function write(record: ScanRecord) {
    const month = monthKeyOf(record.photo.takenAt);
    set(state => ({
      byMonth: {
        ...state.byMonth,
        [month]: { ...state.byMonth[month], [record.photo.id]: record },
      },
    }));
    markDirty(month);
  }

  subscribeToBackground();
  return {
    byMonth: loadAll(),
    put: write,
    fail: photo => {
      const month = monthKeyOf(photo.takenAt);
      const previous = get().byMonth[month]?.[photo.id];
      const attempts =
        previous?.status === 'failed' && previous.version === ANALYSIS_VERSION
          ? previous.attempts + 1
          : 1;
      write({ status: 'failed', version: ANALYSIS_VERSION, photo, attempts });
    },
    retain: (month, ids) => {
      const records = get().byMonth[month];
      if (records === undefined) {
        return;
      }
      const kept = Object.fromEntries(
        Object.entries(records).filter(([id]) => ids.has(id)),
      );
      if (Object.keys(kept).length === Object.keys(records).length) {
        return;
      }
      set(state => ({ byMonth: { ...state.byMonth, [month]: kept } }));
      markDirty(month);
    },
    remove: ids => {
      const byMonth = get().byMonth;
      const changed: Record<MonthKey, MonthRecords> = {};
      for (const [month, records] of Object.entries(byMonth)) {
        if (!Object.keys(records).some(id => ids.has(id))) {
          continue;
        }
        changed[month] = Object.fromEntries(
          Object.entries(records).filter(([id]) => !ids.has(id)),
        );
      }
      const months = Object.keys(changed);
      if (months.length === 0) {
        return;
      }
      set(state => ({ byMonth: { ...state.byMonth, ...changed } }));
      months.forEach(markDirty);
    },
    clear: () => {
      for (const month of Object.keys(get().byMonth)) {
        dirty.add(month);
      }
      set({ byMonth: {} });
      flushScanResults();
    },
  };
});

/** Test-only: forget pending writes. */
export function resetScanResultsForTests() {
  dirty.clear();
  if (writeTimer !== null) {
    clearTimeout(writeTimer);
    writeTimer = null;
  }
  useScanResultsStore.setState({ byMonth: {} });
}
