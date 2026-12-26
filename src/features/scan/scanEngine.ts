import { AppState, type AppStateStatus } from 'react-native';
import { create } from 'zustand';

import { clutterConfig } from '@/config/clutterConfig';
import { analyzePhoto } from '@/features/classifier/analyzePhoto';
import type { ModelPaths } from '@/features/classifier/modelManifest';
import {
  type Photo,
  subscribeToLibraryChanges,
} from '@/features/gallery/api/mediaLibrary';
import {
  canReadPhotos,
  usePhotoAccessStore,
} from '@/features/permissions/usePhotoAccess';
import { AppError, toAppError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import {
  type ClassifierBackend,
  useSettingsStore,
} from '@/store/useSettingsStore';

import { getPowerState, subscribeToScanService } from './api/scanService';
import { createCrashGuard } from './crashGuard';
import { useDecisionsStore } from './decisionsStore';
import { pendingFinds } from './finds';
import { whenInteractionIdle } from './interactionGate';
import { createLibraryIndex, type LibraryTotals } from './libraryIndex';
import { type AheadPauseReason, createAheadGuard } from './scanAhead';
import { createPowerGuard, type PowerPauseReason } from './scanPower';
import { createPrefetcher } from './scanPrefetch';
import { describeScan } from './scanProgress';
import { toAnalyzedRecord } from './scanRecord';
import {
  flushScanResults,
  recordOf,
  useScanResultsStore,
} from './scanResultsStore';
import { createScanSession } from './scanSession';

/**
 * The background clutter scan: one serial loop that analyzes one photo at a
 * time, the one with the most space to win first (libraryIndex, scanQueue),
 * and stores every answer (scanResultsStore). The deck reads those as they
 * come (finds).
 *
 * Inference runs natively on the CPU (SCAN_BACKEND), off the cores the UI
 * uses (inferenceCores), and never starts a step while the user is touching a
 * card (interactionGate), so swiping stays smooth while it works.
 *
 * Background: when the user asks for it (keepScanningInBackground),
 * scanSession keeps the process and the model alive (see also
 * ScanServiceModule.kt). Otherwise the scan pauses while minimized.
 *
 * It stops by itself when the queue is empty, and waits (without spinning)
 * for: photo access, the AI model, a resume, the battery, more swiping (on
 * battery it only works so far ahead: scanAhead), or the foreground.
 * Every input change calls `wake()`.
 */

export type ScanPhase =
  | 'idle'
  | 'waiting-access'
  | 'waiting-model'
  | 'scanning'
  | 'paused'
  | 'done';

export type PauseReason =
  | 'user'
  | 'background'
  | 'error'
  | PowerPauseReason
  | AheadPauseReason;

export interface ScanStatus {
  phase: ScanPhase;
  pauseReason: PauseReason | null;
  /** The photo being checked right now. */
  current: Photo | null;
  /** This scan goes on while the app is minimized. */
  background: boolean;
  /** Every photo on the phone; null until first loaded. */
  library: LibraryTotals | null;
  /** Why it paused with reason 'error'. */
  error: AppError | null;
}

/**
 * The scan always runs on the CPU. On the GPU, the model's compute work holds
 * the GPU for seconds at a time and every app's drawing waits behind it (the
 * whole phone stuttered, frames waiting ~5 s).
 */
export const SCAN_BACKEND: ClassifierBackend = 'cpu';

const INITIAL_STATUS: ScanStatus = {
  phase: 'idle',
  pauseReason: null,
  current: null,
  background: false,
  library: null,
  error: null,
};

export const useScanStatus = create<ScanStatus>()(() => INITIAL_STATUS);

// ---------------------------------------------------------------- inputs

let started = false;
let paths: ModelPaths | null = null;
let canRead = false;
let userPaused = false;
let failurePaused = false;
let appActive = AppState.currentState === 'active';

// ----------------------------------------------------------------- parts

let library = createLibraryIndex();
let power = createPowerGuard();
let ahead = createAheadGuard();
let prefetcher = createPrefetcher();
let crashGuard = createCrashGuard();
const createSession = () =>
  createScanSession({
    isAppActive: () => appActive,
    progress: () => describeScan(useScanStatus.getState().library),
    onServiceChange: background => publish({ background }),
  });
let session = createSession();

let loopRunning = false;
let consecutiveFailures = 0;

const teardown: (() => void)[] = [];

function publish(patch: Partial<ScanStatus>) {
  useScanStatus.setState(patch);
}

/** Photos the user can swipe right now. */
function readyCount(): number {
  return pendingFinds(
    useScanResultsStore.getState().byMonth,
    useDecisionsStore.getState(),
    Date.now(),
  ).photos.length;
}

/** Why the loop can't run right now, or null. */
function blocker(): Pick<ScanStatus, 'phase' | 'pauseReason'> | null {
  if (!canRead) {
    return { phase: 'waiting-access', pauseReason: null };
  }
  if (paths === null) {
    return { phase: 'waiting-model', pauseReason: null };
  }
  if (userPaused) {
    return { phase: 'paused', pauseReason: 'user' };
  }
  if (failurePaused) {
    return { phase: 'paused', pauseReason: 'error' };
  }
  const powerReason = power.blocker();
  if (powerReason !== null) {
    return { phase: 'paused', pauseReason: powerReason };
  }
  const aheadReason = ahead.blocker(readyCount(), power.onBattery());
  if (aheadReason !== null) {
    return { phase: 'paused', pauseReason: aheadReason };
  }
  if (!appActive && !session.isServiceRunning()) {
    return { phase: 'paused', pauseReason: 'background' };
  }
  return null;
}

const DONE = { phase: 'done', pauseReason: null } as const;

function allScanned(): boolean {
  return canRead && library.isLoaded() && library.next() === null;
}

/**
 * Nothing is left to scan, so an earlier error holds nothing up any more: it
 * must not stop the photos that arrive later.
 */
function finish() {
  failurePaused = false;
  consecutiveFailures = 0;
  publish({ ...DONE, current: null, error: null });
}

/** Loads the photo list (unless it changes meanwhile: see isLoaded). */
async function loadLibrary(): Promise<void> {
  const totals = await library.load();
  if (totals !== null && useScanStatus.getState().library !== totals) {
    publish({ library: totals });
  }
}

// ----------------------------------------------------------------- loop

function wake() {
  if (!started || loopRunning) {
    return;
  }
  loop().catch(error => logger.error('Scan loop crashed', { error }));
}

async function loop() {
  loopRunning = true;
  try {
    for (;;) {
      const blocked = blocker();
      if (blocked !== null) {
        // With nothing left to scan, nothing is held up either.
        if (allScanned()) {
          finish();
        } else {
          publish({ ...blocked, current: null });
        }
        return;
      }
      await loadLibrary();
      if (!library.isLoaded() || blocker() !== null) {
        continue; // things changed while we looked: decide again
      }
      const photo = library.next();
      if (photo === null) {
        finish();
        return;
      }
      publish({
        phase: 'scanning',
        pauseReason: null,
        current: photo,
        error: null,
      });
      await session.begin();
      await scanOne(photo);
      session.refreshNotification();
    }
  } catch (error) {
    // Reading the library failed: wait for a retry (resume()).
    const appError = toAppError(error, 'MEDIA_QUERY_FAILED');
    logger.error('Scan stopped', { error: appError });
    failurePaused = true;
    publish({
      phase: 'paused',
      pauseReason: 'error',
      current: null,
      error: appError,
    });
  } finally {
    loopRunning = false;
    endSession();
  }
}

function endSession() {
  prefetcher.drop();
  session.end();
}

async function scanOne(photo: Photo) {
  const modelPaths = paths;
  if (modelPaths === null) {
    return;
  }
  const prepared = prefetcher.take(photo);
  ahead.photoChecked(); // also a failing one: it costs battery too
  crashGuard.enter(photo);
  prefetcher.start(library.after(photo));
  try {
    const result = await analyzePhoto(photo, modelPaths, {
      // Never alongside a swipe: wait until the finger is off the card.
      hooks: { beforeStep: whenInteractionIdle },
      backend: SCAN_BACKEND,
      prepared,
    }).finally(crashGuard.leave);
    useScanResultsStore.getState().put(toAnalyzedRecord(photo, result));
    consecutiveFailures = 0;
  } catch (error) {
    const appError = toAppError(error, 'CLASSIFY_FAILED');
    if (appError.code === 'PERMISSION_DENIED') {
      // Revoked while we ran: wait until a fresh check says otherwise.
      canRead = false;
      usePhotoAccessStore
        .getState()
        .refresh()
        .then(access =>
          configureScan({ paths, canRead: canReadPhotos(access) }),
        )
        .catch(() => undefined);
      return;
    }
    if (appError.code === 'MODEL_UNAVAILABLE') {
      // Not this photo's fault: no attempt counted, nothing else will work.
      failurePaused = true;
      publish({ error: appError });
      return;
    }
    logger.warn('Scan: photo failed', {
      code: appError.code,
      message: appError.message,
    });
    const results = useScanResultsStore.getState();
    const failedBefore = recordOf(results.byMonth, photo) !== undefined;
    results.fail(photo);
    library.defer(photo); // tried again after all the others
    if (failedBefore) {
      // Bad photos all meet at the end of the queue: their retries failing in
      // a row says nothing about the scan itself.
      return;
    }
    consecutiveFailures += 1;
    if (consecutiveFailures >= clutterConfig.scan.maxFailuresInARow) {
      failurePaused = true;
      publish({ error: appError });
    }
  }
}

/** Did the last run die on a photo? Counts it, and stops a crash loop. */
function checkLastRun() {
  const { deaths, photo } = crashGuard.check();
  if (photo !== null) {
    // An attempt like any other: a photo that keeps crashing is skipped.
    useScanResultsStore.getState().fail(photo);
    flushScanResults(); // on disk before the next crash
  }
  if (deaths >= clutterConfig.scan.maxCrashesInARow) {
    logger.error('Scan paused: the app keeps dying during it', { deaths });
    failurePaused = true;
    publish({
      error: new AppError('CLASSIFY_FAILED', {
        message: `Died ${deaths} times in a row while scanning`,
        userMessage:
          'Picwise closed several times while scanning. Your phone may be low on memory: close other apps, then try again.',
      }),
    });
  }
}

// ------------------------------------------------------------ listeners

function onAppStateChange(state: AppStateStatus) {
  const nowActive = state === 'active';
  if (nowActive === appActive) {
    return;
  }
  appActive = nowActive;
  if (appActive) {
    // Asked for just now, and the permission dialog was in the way.
    session.ensureService().catch(() => undefined);
  }
  wake();
}

/** Re-reads the library after a change (also our own deletes). */
function invalidate() {
  library.invalidate();
  prefetcher.drop();
  if (canRead) {
    // Also while the scan can't run: the deck shows the totals, and whether
    // anything is left to scan at all.
    loadLibrary()
      .then(wake)
      .catch(error =>
        logger.warn('Scan: reading the library failed', { error }),
      );
  }
  wake();
}

// ------------------------------------------------------------------ API

/** Subscribes to the app, library and service. Idempotent. */
export function startScanEngine(): void {
  if (started) {
    return;
  }
  started = true;
  checkLastRun();
  appActive = AppState.currentState === 'active';
  const appState = AppState.addEventListener('change', onAppStateChange);
  teardown.push(() => appState.remove());
  teardown.push(subscribeToLibraryChanges(invalidate));
  teardown.push(
    subscribeToScanService({
      onPauseRequested: () => pauseScan(),
      onPowerStateChanged: state => {
        power.update(state);
        wake();
      },
      onServiceStopped: reason => {
        logger.warn('Scan service stopped by the system', { reason });
        session.serviceStopped();
        wake();
      },
    }),
  );
  getPowerState().then(state => {
    power.update(state);
    wake();
  });
  // Swiping makes room for more cards.
  teardown.push(
    useDecisionsStore.subscribe((state, previous) => {
      const decided =
        state.kept.size +
        state.marked.size -
        (previous.kept.size + previous.marked.size);
      if (decided > 0) {
        ahead.photosSwiped(decided);
      }
      const { pauseReason } = useScanStatus.getState();
      if (pauseReason === 'enough-ready' || pauseReason === 'enough-checked') {
        wake();
      }
    }),
  );
  // Settings that change what the loop may do.
  teardown.push(
    useSettingsStore.subscribe((state, previous) => {
      if (state.pauseOnLowBattery !== previous.pauseOnLowBattery) {
        power.clearOverride();
        wake();
      }
    }),
  );
  wake();
}

/** What the scan needs: the model's files (null = not ready) and access. */
export function configureScan(input: {
  paths: ModelPaths | null;
  canRead: boolean;
}): void {
  const gainedAccess = input.canRead && !canRead;
  paths = input.paths;
  canRead = input.canRead;
  if (gainedAccess) {
    invalidate();
  } else {
    wake();
  }
}

/**
 * Keeps the running scan going while the app is minimized. Only ever call it
 * from a tap: Google Play requires this service to be started by the user.
 */
export async function keepScanningInBackground(): Promise<void> {
  await session.requestBackground();
}

export function pauseScan(): void {
  userPaused = true;
  publish({ phase: 'paused', pauseReason: 'user', current: null });
  // The current photo finishes; the loop stops before the next one.
  if (!loopRunning) {
    endSession();
  }
}

/**
 * The user asked to scan now: resumes after a pause, retries after an error,
 * or overrides the battery pause on screen ("Scan anyway").
 */
export function resumeScan(): void {
  userPaused = false;
  const { pauseReason } = useScanStatus.getState();
  power.override(pauseReason);
  ahead.override(pauseReason);
  if (failurePaused) {
    failurePaused = false;
    consecutiveFailures = 0;
    publish({ error: null });
    invalidate();
    return;
  }
  wake();
}

/**
 * Body of the 'PicwiseScanKeepAlive' headless task (index.js): resolves when
 * the scan stops, which finishes the task.
 */
export function keepAliveTask(): Promise<void> {
  return session.untilStopped();
}

/**
 * Reads the library again (e.g. after clearing scan data, or when other
 * photos may have been shared with us).
 */
export function rescanAll(): void {
  invalidate();
}

/** Test-only: back to a fresh engine. */
export function resetScanEngineForTests(): void {
  teardown.splice(0).forEach(fn => fn());
  endSession();
  started = false;
  paths = null;
  canRead = false;
  userPaused = false;
  failurePaused = false;
  appActive = true;
  loopRunning = false;
  consecutiveFailures = 0;
  library = createLibraryIndex();
  power = createPowerGuard();
  ahead = createAheadGuard();
  prefetcher = createPrefetcher();
  crashGuard = createCrashGuard();
  session = createSession();
  useScanStatus.setState(INITIAL_STATUS);
}
