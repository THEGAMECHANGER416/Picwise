import { useEffect } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';

import { logger } from '@/lib/logger';

import {
  cancelModelDownload,
  deleteModelFiles,
  getModelStatus,
  type ModelStatus,
  startModelDownload,
} from './api/modelFiles';
import { releaseClassifier } from './classifier';

/** How often status is re-read while a download or verification runs. */
export const POLL_INTERVAL_MS = 1_000;

interface ModelStoreState {
  /** null until the first check resolves. */
  status: ModelStatus | null;
  /** A start / cancel / delete is in flight. */
  busy: boolean;
  refresh: () => Promise<void>;
  /** Rejects with an AppError (e.g. INSUFFICIENT_STORAGE). */
  startDownload: () => Promise<void>;
  cancelDownload: () => Promise<void>;
  /** Frees the model from memory, then deletes its files. */
  deleteModel: () => Promise<void>;
}

// Bumped by every mutation: a status read that started before one is stale.
let generation = 0;
let pollTimer: ReturnType<typeof setTimeout> | null = null;

function isActive(status: ModelStatus | null): boolean {
  return status?.state === 'downloading' || status?.state === 'verifying';
}

function stopPolling() {
  if (pollTimer !== null) {
    clearTimeout(pollTimer);
    pollTimer = null;
  }
}

/** Polls only while something is happening and the app is on screen. */
function schedulePoll(status: ModelStatus | null) {
  stopPolling();
  if (isActive(status) && AppState.currentState === 'active') {
    pollTimer = setTimeout(() => {
      pollTimer = null;
      useModelStore.getState().refresh();
    }, POLL_INTERVAL_MS);
  }
}

/**
 * The AI model's download state, shared by the viewer and Settings.
 * Not persisted: the native side (files + DownloadManager) is the source of
 * truth, and a download keeps going while the app is closed.
 */
export const useModelStore = create<ModelStoreState>()((set, get) => {
  /** Runs a mutation, then re-reads status (also when the mutation failed). */
  async function mutate(action: () => Promise<void>): Promise<void> {
    generation += 1;
    set({ busy: true });
    try {
      await action();
    } finally {
      generation += 1;
      set({ busy: false });
      await get().refresh();
    }
  }

  return {
    status: null,
    busy: false,
    refresh: async () => {
      const startedAt = generation;
      try {
        const status = await getModelStatus();
        if (startedAt !== generation) {
          return; // a mutation ran meanwhile; its own refresh wins
        }
        set({ status });
        schedulePoll(status);
      } catch (error) {
        logger.warn('Model status check failed', { error });
        if (startedAt === generation) {
          schedulePoll(get().status); // keep polling through a hiccup
        }
      }
    },
    startDownload: () => mutate(startModelDownload),
    cancelDownload: () => mutate(cancelModelDownload),
    deleteModel: () =>
      mutate(async () => {
        await releaseClassifier();
        await deleteModelFiles();
      }),
  };
});

let appStateSubscribed = false;
function subscribeToForeground() {
  if (appStateSubscribed) {
    return;
  }
  appStateSubscribed = true;
  AppState.addEventListener('change', state => {
    if (state === 'active') {
      // Progress made (or finished) while we were away.
      useModelStore.getState().refresh();
    } else {
      stopPolling();
    }
  });
}

/** Current model status (checked on first use, kept fresh while it changes). */
export function useModelStatus() {
  const status = useModelStore(s => s.status);
  const busy = useModelStore(s => s.busy);

  useEffect(() => {
    subscribeToForeground();
    if (useModelStore.getState().status === null) {
      useModelStore.getState().refresh();
    }
  }, []);

  return { status, busy };
}

/** Test-only: forget module state between tests. */
export function resetModelStoreForTests() {
  generation = 0;
  stopPolling();
  useModelStore.setState({ status: null, busy: false });
}
