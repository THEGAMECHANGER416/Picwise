import type { Classification } from '@/features/classifier/classifier';
import {
  CLUTTER_THRESHOLD,
  type ClutterResult,
  scoreClutter,
} from '@/features/classifier/clutterScore';
import { readHints } from '@/features/classifier/photoContext';
import {
  type ImageKind,
  KINDS,
  PHOTO_QUALITIES,
  type PhotoQuality,
  subtypesOf,
} from '@/features/classifier/questions';
import type { Photo } from '@/features/gallery/api/mediaLibrary';

/**
 * What a background scan remembers about one photo. It keeps the model's
 * answers, not the verdict: the clutter score is recomputed from them on read
 * (`scoreRecord`), so tuning the scoring rules applies to every scanned photo
 * without running the model again, and age-based evidence stays current.
 */

/**
 * Bump when what the model is asked (questions.ts) or the model itself
 * changes: older records are then scanned again.
 */
export const ANALYSIS_VERSION = 1;

/** A photo that failed this many times is skipped from then on. */
export const MAX_ATTEMPTS = 3;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface AnalyzedRecord {
  status: 'ok';
  version: number;
  photo: Photo;
  /** The kind whose subtype question was asked. */
  kind: ImageKind;
  subtypes: Partial<Record<string, number>>;
  /** Camera photos only. */
  quality: Partial<Record<PhotoQuality, number>> | null;
}

export interface FailedRecord {
  status: 'failed';
  version: number;
  photo: Photo;
  attempts: number;
}

export type ScanRecord = AnalyzedRecord | FailedRecord;

export function toAnalyzedRecord(
  photo: Photo,
  result: Classification,
): AnalyzedRecord {
  return {
    status: 'ok',
    version: ANALYSIS_VERSION,
    photo,
    kind: result.kind.label,
    subtypes: { ...result.subtype.probabilities },
    quality: result.quality ? { ...result.quality.probabilities } : null,
  };
}

/** Done with this photo: analyzed at the current version, or given up on. */
export function isSettled(record: ScanRecord | undefined): boolean {
  if (record === undefined || record.version !== ANALYSIS_VERSION) {
    return false;
  }
  return record.status === 'ok' || record.attempts >= MAX_ATTEMPTS;
}

export interface ScoredPhoto {
  photo: Photo;
  probability: number;
  reasons: string[];
}

/**
 * Verdicts by record, for the day they were scored on. Records are never
 * mutated (a rescan stores a new object), and the deck, the month picker and
 * the notification all ask about the same ones again and again while a scan
 * runs: scoring each once a day keeps those reads cheap, and gives the same
 * result object every time.
 */
const scored = new WeakMap<
  ScanRecord,
  { day: number; result: ClutterResult | null }
>();

/** The clutter verdict for a record, as of `now`; null if not analyzed. */
export function scoreRecord(
  record: ScanRecord,
  now: number,
): ClutterResult | null {
  const day = Math.floor(now / DAY_MS);
  const cached = scored.get(record);
  if (cached !== undefined && cached.day === day) {
    return cached.result;
  }
  const result = computeScore(record, now);
  scored.set(record, { day, result });
  return result;
}

function computeScore(record: ScanRecord, now: number): ClutterResult | null {
  if (record.status !== 'ok' || record.version !== ANALYSIS_VERSION) {
    return null;
  }
  const { photo } = record;
  const known = Number.isFinite(photo.takenAt) && photo.takenAt > 0;
  return scoreClutter({
    kind: record.kind,
    subtypeProbabilities: record.subtypes,
    qualityProbabilities: record.quality ?? undefined,
    hints: readHints(photo.name ?? '', photo.bucket ?? ''),
    ageDays: known ? Math.max(0, (now - photo.takenAt) / DAY_MS) : 0,
  });
}

export function isClutter(result: ClutterResult | null): boolean {
  return result !== null && result.probability >= CLUTTER_THRESHOLD;
}

// ------------------------------------------------------------ validation

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function finiteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function sanitizePhoto(raw: unknown): Photo | null {
  if (!isObject(raw)) {
    return null;
  }
  const { id, uri, width, height, sizeBytes, takenAt, mimeType, bucket, name } =
    raw;
  if (
    typeof id !== 'string' ||
    typeof uri !== 'string' ||
    !finiteNumber(width) ||
    !finiteNumber(height) ||
    !finiteNumber(sizeBytes) ||
    !finiteNumber(takenAt)
  ) {
    return null;
  }
  return {
    id,
    uri,
    width,
    height,
    sizeBytes,
    takenAt,
    mimeType: typeof mimeType === 'string' ? mimeType : 'image/*',
    bucket: typeof bucket === 'string' ? bucket : '',
    name: typeof name === 'string' ? name : '',
  };
}

function probabilities(
  raw: unknown,
  keys: readonly string[],
): Partial<Record<string, number>> | null {
  if (!isObject(raw)) {
    return null;
  }
  const out: Partial<Record<string, number>> = {};
  for (const key of keys) {
    const value = raw[key];
    if (finiteNumber(value)) {
      out[key] = Math.min(1, Math.max(0, value));
    }
  }
  return out;
}

/** Whatever was on disk → a valid record, or null (dropped: rescanned). */
export function sanitizeRecord(raw: unknown): ScanRecord | null {
  if (!isObject(raw) || !finiteNumber(raw.version)) {
    return null;
  }
  const photo = sanitizePhoto(raw.photo);
  if (photo === null) {
    return null;
  }
  if (raw.status === 'failed') {
    return finiteNumber(raw.attempts) && raw.attempts > 0
      ? {
          status: 'failed',
          version: raw.version,
          photo,
          attempts: Math.floor(raw.attempts),
        }
      : null;
  }
  if (raw.status !== 'ok') {
    return null;
  }
  const kind = KINDS.find(k => k === raw.kind);
  if (kind === undefined) {
    return null;
  }
  const subtypes = probabilities(raw.subtypes, subtypesOf(kind));
  if (subtypes === null) {
    return null;
  }
  const quality =
    raw.quality === null || raw.quality === undefined
      ? null
      : probabilities(raw.quality, PHOTO_QUALITIES);
  return {
    status: 'ok',
    version: raw.version,
    photo,
    kind,
    subtypes,
    quality: quality as AnalyzedRecord['quality'],
  };
}
