import type { Photo } from '@/features/gallery/api/mediaLibrary';
import { logger } from '@/lib/logger';
import { storage } from '@/lib/storage';

import { sanitizePhoto } from './scanRecord';

/**
 * Notices a scan that keeps taking the app down with it (a native crash, or
 * Android killing it for memory): JS can't catch either, and the scan starts
 * by itself, so every launch would run into it again. The photo being scanned
 * is on disk while it is, so one still there at launch means the app died.
 * (Or was closed right then, which is why one time means little.)
 */
const KEY = 'scan.inFlight';

interface Stored {
  /** Times in a row the app died before any photo got through. */
  deaths: number;
  /** The photo being scanned; null once its death has been counted. */
  photo: Photo | null;
}

function read(): Stored | null {
  try {
    const raw = storage.getString(KEY);
    if (raw === undefined) {
      return null;
    }
    const { deaths, photo } = JSON.parse(raw) as Record<string, unknown>;
    return {
      deaths: typeof deaths === 'number' && deaths > 0 ? deaths : 0,
      photo: sanitizePhoto(photo),
    };
  } catch {
    return null;
  }
}

function write(value: Stored | null): void {
  try {
    if (value === null) {
      storage.remove(KEY);
    } else {
      storage.set(KEY, JSON.stringify(value));
    }
  } catch (error) {
    logger.warn('Scan crash guard not saved', { error });
  }
}

export interface CrashGuard {
  /** Call once at launch: what the last run died on, if it did. */
  check: () => Stored;
  /** `photo` is about to be scanned. */
  enter: (photo: Photo) => void;
  /** The scan came back from it, with a result or an error. */
  leave: () => void;
}

export function createCrashGuard(): CrashGuard {
  let deaths = 0;
  return {
    check: () => {
      const last = read();
      const photo = last?.photo ?? null;
      deaths = (last?.deaths ?? 0) + (photo === null ? 0 : 1);
      if (photo !== null) {
        // Counted: a launch that doesn't scan must not count it again.
        write({ deaths, photo: null });
      }
      return { deaths, photo };
    },
    enter: photo => write({ deaths, photo }),
    leave: () => {
      deaths = 0;
      write(null);
    },
  };
}
