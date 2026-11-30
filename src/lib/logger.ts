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
  try {
    const raw = storage.getString(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    cache = Array.isArray(parsed) ? (parsed as LogEntry[]) : [];
  } catch {
    cache = [];
  }
  return cache;
}

/** Warn bursts are coalesced into one write; errors are written at once (a crash may follow). */
const FLUSH_DELAY_MS = 250;
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function flush(): void {
  if (flushTimer !== null) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  try {
    storage.set(STORAGE_KEY, JSON.stringify(loadEntries()));
  } catch {
    // Logging must never crash the app.
  }
}

function persist(entry: LogEntry): void {
  const entries = loadEntries();
  entries.push(entry);
  if (entries.length > MAX_LOG_ENTRIES) {
    entries.splice(0, entries.length - MAX_LOG_ENTRIES);
  }
  if (entry.level === 'error') {
    flush();
  } else if (flushTimer === null) {
    flushTimer = setTimeout(flush, FLUSH_DELAY_MS);
  }
}

const MAX_DEPTH = 3;
const MAX_STACK_CHARS = 2000;

/**
 * Makes a context value JSON-safe. Errors keep name/message/stack plus
 * `code` (AppError / native rejection code) and their `cause` chain, which is
 * usually where the real reason (the native error) lives.
 */
function toLoggable(value: unknown, depth = 0): unknown {
  if (value instanceof Error) {
    const withExtras = value as Error & { code?: unknown; cause?: unknown };
    return {
      name: value.name,
      message: value.message,
      ...(withExtras.code !== undefined && { code: withExtras.code }),
      stack: value.stack?.slice(0, MAX_STACK_CHARS),
      ...(withExtras.cause !== undefined &&
        depth < MAX_DEPTH && {
          cause: toLoggable(withExtras.cause, depth + 1),
        }),
    };
  }
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (depth >= MAX_DEPTH) {
    return '[…]';
  }
  if (Array.isArray(value)) {
    return value.map(item => toLoggable(item, depth + 1));
  }
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    out[key] = toLoggable(item, depth + 1);
  }
  return out;
}

function serialise(context?: Record<string, unknown>) {
  return context ? (toLoggable(context) as Record<string, unknown>) : undefined;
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
    if (flushTimer !== null) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    try {
      storage.remove(STORAGE_KEY);
    } catch {
      // Logging must never crash the app.
    }
  },
};
