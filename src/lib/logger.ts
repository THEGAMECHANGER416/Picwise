import { storage } from './storage';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogEntry {
  /** Epoch ms. */
  t: number;
  level: LogLevel;
  message: string;
  context?: Record<string, unknown>;
}

const STORAGE_KEY = 'logs';
export const MAX_LOG_ENTRIES = 200;

/** Levels persisted to the on-device ring buffer (debug/info are console-only). */
const PERSISTED: ReadonlySet<LogLevel> = new Set(['warn', 'error']);

/** In-memory mirror of the persisted buffer: parsed once, then appended to. */
let cache: LogEntry[] | null = null;

function loadEntries(): LogEntry[] {
  if (cache) {
    return cache;
  }
  const raw = storage.getString(STORAGE_KEY);
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    cache = Array.isArray(parsed) ? (parsed as LogEntry[]) : [];
  } catch {
    cache = [];
  }
  return cache;
}

function persist(entry: LogEntry): void {
  const entries = loadEntries();
  entries.push(entry);
  if (entries.length > MAX_LOG_ENTRIES) {
    entries.splice(0, entries.length - MAX_LOG_ENTRIES);
  }
  storage.set(STORAGE_KEY, JSON.stringify(entries));
}

/** Errors are not JSON-serialisable; keep what's useful for debugging. */
function serialise(context?: Record<string, unknown>) {
  if (!context) {
    return undefined;
  }
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(context)) {
    out[key] =
      value instanceof Error
        ? { name: value.name, message: value.message, stack: value.stack }
        : value;
  }
  return out;
}

function log(
  level: LogLevel,
  message: string,
  context?: Record<string, unknown>,
) {
  if (__DEV__) {
    const method = level === 'debug' ? 'log' : level;
    // eslint-disable-next-line no-console
    console[method](`[${level}] ${message}`, context ?? '');
  }
  if (PERSISTED.has(level)) {
    try {
      persist({ t: Date.now(), level, message, context: serialise(context) });
    } catch {
      // Logging must never crash the app.
    }
  }
}

/**
 * Privacy-first logger: nothing ever leaves the device. warn/error entries
 * are kept in a bounded MMKV ring buffer for diagnosing issues on-device
 * (and a future opt-in "share diagnostics" export).
 */
export const logger = {
  debug: (message: string, context?: Record<string, unknown>) =>
    log('debug', message, context),
  info: (message: string, context?: Record<string, unknown>) =>
    log('info', message, context),
  warn: (message: string, context?: Record<string, unknown>) =>
    log('warn', message, context),
  error: (message: string, context?: Record<string, unknown>) =>
    log('error', message, context),
  /** Persisted entries, oldest first (a copy: callers can't mutate the buffer). */
  entries: (): LogEntry[] => [...loadEntries()],
  /** Number of persisted entries (no copy). */
  count: (): number => loadEntries().length,
  clear: () => {
    cache = [];
    storage.remove(STORAGE_KEY);
  },
};
