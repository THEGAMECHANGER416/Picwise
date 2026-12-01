import { useCallback } from 'react';
import { create } from 'zustand';

import {
  deleteAnalysisFile,
  exportPhotoForAnalysis,
} from '@/features/gallery/api/mediaLibrary';
import { type AppError, toAppError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { useSettingsStore } from '@/store/useSettingsStore';

import { type Classification, classifyImage } from './classifier';
import type { ModelPaths } from './modelManifest';

export type ClassificationEntry =
  | { phase: 'preparing' | 'loading-model' | 'analyzing' }
  | { phase: 'done'; result: Classification }
  | { phase: 'error'; error: AppError };

/** Results kept in memory (swiping back shows them again). */
export const MAX_CACHED_RESULTS = 50;

interface ClassificationState {
  /**
   * By photo id. A Map, not an object: photo ids are numeric strings, which
   * objects enumerate in numeric order instead of insertion order.
   * Insertion order = least recently updated first.
   */
  entries: ReadonlyMap<string, ClassificationEntry>;
  /** No-op while that photo is already being classified. */
  classify: (photoId: string, paths: ModelPaths) => Promise<void>;
}

function isRunning(entry: ClassificationEntry | undefined): boolean {
  return (
    entry !== undefined && entry.phase !== 'done' && entry.phase !== 'error'
  );
}

/**
 * Per-photo classification results, outside any component so a run finishes
 * (and is remembered) even if the viewer closes mid-way. Not persisted.
 */
export const useClassificationStore = create<ClassificationState>()(
  (set, get) => {
    function put(photoId: string, entry: ClassificationEntry) {
      set(state => {
        const entries = new Map(state.entries);
        entries.delete(photoId); // re-inserted last: most recently updated
        // Evict the least recently updated finished results, never a running one.
        let excess = entries.size + 1 - MAX_CACHED_RESULTS;
        for (const [id, existing] of entries) {
          if (excess <= 0) {
            break;
          }
          if (!isRunning(existing)) {
            entries.delete(id);
            excess -= 1;
          }
        }
        entries.set(photoId, entry);
        return { entries };
      });
    }

    return {
      entries: new Map(),
      classify: async (photoId, paths) => {
        if (isRunning(get().entries.get(photoId))) {
          return;
        }
        put(photoId, { phase: 'preparing' });
        let file: string | null = null;
        try {
          file = await exportPhotoForAnalysis(photoId);
          const backend = useSettingsStore.getState().classifierBackend;
          const result = await classifyImage(file, { paths, backend }, phase =>
            put(photoId, { phase }),
          );
          put(photoId, { phase: 'done', result });
        } catch (error) {
          const appError = toAppError(error, 'CLASSIFY_FAILED');
          logger.warn('Photo classification failed', {
            code: appError.code,
            message: appError.message,
          });
          put(photoId, { phase: 'error', error: appError });
        } finally {
          if (file !== null) {
            await deleteAnalysisFile(file);
          }
        }
      },
    };
  },
);

/** The classification state of one photo, and a function to (re)run it. */
export function useClassification(photoId: string | undefined) {
  const entry = useClassificationStore(s =>
    photoId === undefined ? undefined : s.entries.get(photoId),
  );
  const classify = useClassificationStore(s => s.classify);
  const run = useCallback(
    (paths: ModelPaths) => {
      if (photoId !== undefined) {
        classify(photoId, paths);
      }
    },
    [photoId, classify],
  );
  return { entry, run };
}
