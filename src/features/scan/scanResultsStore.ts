import { AppState } from 'react-native';
import { create } from 'zustand';

import { clutterConfig } from '@/config/clutterConfig';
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
 * month, not the whole library. Writes are batched (`saveResultsEveryMs`) and
 * flushed when the app is backgrounded.
 *
 * Records are replaced, never mutated: a month's object changes identity
 * whenever one of its records does, so selectors stay cheap.
 */

export type MonthRecords = Readonly<Record<string, ScanRecord>>;
export type ScanResults = Readonly<Record<MonthKey, MonthRecords>>;

/** What is stored about a photo, if anything. */
export function recordOf(
  results: ScanResults,
  photo: Pick<Photo, 'id' | 'takenAt'>,
): ScanRecord | undefined {
  return results[monthKeyOf(photo.takenAt)]?.[photo.id];
}

const INDEX_KEY = 'scan.months';
const monthStorageKey = (month: MonthKey) => `scan.month.${month}`;

/**
 * Results are written every `saveResultsEveryMs`, a few at a time: each write serializes
 * the whole month on the JS thread, which also runs the swipes' callbacks.
 * Flushed when the app goes to the background; a crash loses a few seconds
 * of results at most (they're simply scanned again).
 */
interface ScanResultsState {
  byMonth: ScanResults;
  /** Stores an analysis (or a failure) for a photo. */
  put: (record: ScanRecord) => void;
  /** Counts one more failed attempt for a photo. */
  fail: (photo: Photo) => void;
  /**
   * Forgets records of photos that are gone (deleted, or moved to another
   * date). `photos` is the complete current library.
   */
  retain: (photos: readonly Photo[]) => void;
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
    writeTimer = setTimeout(
      flushScanResults,
      clutterConfig.scan.saveResultsEveryMs,
    );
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

  /** Keeps matching records; months without a change keep their identity. */
  function filterRecords(keep: (id: string, month: MonthKey) => boolean) {
    const changed: Record<MonthKey, MonthRecords> = {};
    for (const [month, records] of Object.entries(get().byMonth)) {
      const entries = Object.entries(records);
      const kept = entries.filter(([id]) => keep(id, month));
      if (kept.length < entries.length) {
        changed[month] = Object.fromEntries(kept);
      }
    }
    const months = Object.keys(changed);
    if (months.length > 0) {
      set(state => ({ byMonth: { ...state.byMonth, ...changed } }));
      months.forEach(markDirty);
    }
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
    retain: photos => {
      const monthOf = new Map(photos.map(p => [p.id, monthKeyOf(p.takenAt)]));
      filterRecords((id, month) => monthOf.get(id) === month);
    },
    remove: ids => filterRecords(id => !ids.has(id)),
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
