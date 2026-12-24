import { AppState, type AppStateStatus } from 'react-native';
import { create } from 'zustand';

import {
  analyzePhoto,
  discardPrepared,
  type PreparedPhoto,
  preparePhoto,
} from '@/features/classifier/analyzePhoto';
import { holdClassifier } from '@/features/classifier/classifier';
import type { ModelPaths } from '@/features/classifier/modelManifest';
import {
  fetchMonthSummaries,
  fetchPhotosInRange,
  filterExistingPhotos,
  MAX_PAGE_SIZE,
  type MonthSummary,
  type Photo,
  subscribeToLibraryChanges,
} from '@/features/gallery/api/mediaLibrary';
import {
  canReadPhotos,
  usePhotoAccessStore,
} from '@/features/permissions/usePhotoAccess';
import { type AppError, toAppError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import {
  type ClassifierBackend,
  useSettingsStore,
} from '@/store/useSettingsStore';

import {
  getPowerState,
  type PowerState,
  requestScanNotificationsOnce,
  type ScanProgress,
  startKeepAlive,
  startScanService,
  stopKeepAlive,
  stopScanService,
  subscribeToScanService,
  updateScanService,
} from './api/scanService';
import { useDecisionsStore } from './decisionsStore';
import { forgetPhotos } from './forgetPhotos';
import { whenInteractionIdle } from './interactionGate';
import { formatMonth, type MonthKey, monthRange } from './months';
import { orderMonths, orderPhotos } from './scanQueue';
import {
  isClutter,
  isSettled,
  scoreRecord,
  toAnalyzedRecord,
} from './scanRecord';
import { useScanResultsStore } from './scanResultsStore';

/**
 * The background clutter scan: one serial loop that analyzes one photo at a
 * time, month by month (newest first, the month on screen first), and stores
 * every answer (scanResultsStore). The deck reads those results as they come.
 *
 * Inference runs natively on the CPU, off the cores the UI uses
 * (SCAN_BACKEND, inferenceCores), and
 * never starts a step while the user is touching a card (interactionGate),
 * so swiping stays smooth while it works.
 *
 * Background: while it scans, a foreground service (with a progress
 * notification) keeps the process alive and a headless "keep-alive" task
 * keeps JS timers running (see ScanServiceModule.kt). The classifier is held
 * so it isn't freed on backgrounding. Without the service (turned off in
 * Settings, or refused by Android) the scan pauses while minimized.
 *
 * It stops by itself when the queue is empty, and waits (without spinning)
 * for: photo access, the AI model, a resume, the battery, or the foreground.
 * Every input change calls `wake()`.
 */

export type ScanPhase =
  | 'idle'
  | 'waiting-access'
  | 'waiting-model'
  | 'scanning'
  | 'paused'
  | 'done';

/** Pauses that protect the battery; the user can scan anyway (resumeScan). */
export type PowerPauseReason = 'power-saving' | 'low-battery';

export type PauseReason = 'user' | 'background' | 'error' | PowerPauseReason;

export interface ScanStatus {
  phase: ScanPhase;
  pauseReason: PauseReason | null;
  /** The month being scanned right now. */
  current: MonthKey | null;
  /** The month the user is looking at (scanned first). */
  focus: MonthKey | null;
  /** Every month with photos, newest first; null until first loaded. */
  months: readonly MonthSummary[] | null;
  /** Why it paused with reason 'error'. */
  error: AppError | null;
}

/**
 * The scan always runs on the CPU, off the cores the UI uses. On the GPU, the
 * model's compute work holds the GPU for seconds at a time and every app's
 * drawing waits behind it (the whole phone stuttered, frames waiting ~5 s).
 */
export const SCAN_BACKEND: ClassifierBackend = 'cpu';

/** In a row, after which the scan pauses (one bad photo is just skipped). */
export const MAX_CONSECUTIVE_FAILURES = 5;
/** Battery at or under this (and not plugged in) pauses the scan. */
export const LOW_BATTERY_PERCENT = 15;
/** The notification is updated at most this often. */
export const NOTIFICATION_INTERVAL_MS = 1_000;

export const useScanStatus = create<ScanStatus>()(() => ({
  phase: 'idle',
  pauseReason: null,
  current: null,
  focus: null,
  months: null,
  error: null,
}));

// ---------------------------------------------------------------- inputs

let started = false;
let paths: ModelPaths | null = null;
let canRead = false;
let userPaused = false;
let failurePaused = false;
let appActive = AppState.currentState === 'active';
const UNKNOWN_POWER: PowerState = {
  batteryLevel: -1,
  charging: false,
  powerSave: false,
};
let power: PowerState = UNKNOWN_POWER;
/**
 * The battery pause the user chose to scan through ("Scan anyway"). Holds
 * only while that same reason applies: plugging in clears it, and a low
 * battery asks again even if power saving was already overridden.
 */
let powerOverride: PowerPauseReason | null = null;

// ----------------------------------------------------------------- state

let loopRunning = false;
/** Bumped by a library change: anything fetched before it is stale. */
let generation = 0;
let consecutiveFailures = 0;

let summaries: MonthSummary[] | null = null;
/** Photos of a month still to scan, in scan order (front = next). */
const queues = new Map<MonthKey, Photo[]>();
/** Months with nothing left to scan (until the library changes). */
const finished = new Set<MonthKey>();

/** Holding the classifier, and the service when it could start. */
let active = false;
let serviceRunning = false;
let releaseHold: (() => void) | null = null;
let lastNotificationAt = 0;
/** The keep-alive headless task(s), resolved when the scan stops. */
let keepAliveWaiters: (() => void)[] = [];

const teardown: (() => void)[] = [];

function publish(patch: Partial<ScanStatus>) {
  useScanStatus.setState(patch);
}

/**
 * Why the battery needs protecting right now, or null. Never while plugged
 * in: power saving can stay on during charging (Samsung keeps it on up to
 * 90%), but there is no battery to save then.
 */
function powerConcern(): PowerPauseReason | null {
  if (!useSettingsStore.getState().pauseOnLowBattery || power.charging) {
    return null;
  }
  if (power.batteryLevel >= 0 && power.batteryLevel <= LOW_BATTERY_PERCENT) {
    return 'low-battery';
  }
  return power.powerSave ? 'power-saving' : null;
}

function setPower(state: PowerState) {
  power = state;
  if (powerConcern() !== powerOverride) {
    powerOverride = null;
  }
  wake();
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
  const concern = powerConcern();
  if (concern !== null && concern !== powerOverride) {
    return { phase: 'paused', pauseReason: concern };
  }
  if (!appActive && !serviceRunning) {
    return { phase: 'paused', pauseReason: 'background' };
  }
  return null;
}

// ---------------------------------------------------------------- months

async function loadSummaries(): Promise<MonthSummary[]> {
  if (summaries !== null) {
    return summaries;
  }
  const id = generation;
  const loaded = await fetchMonthSummaries();
  if (id === generation) {
    summaries = loaded;
    publish({ months: loaded });
  }
  return loaded;
}

/** The month's photos still to scan, fetched (and pruned) on first use. */
async function queueFor(month: MonthKey): Promise<Photo[] | null> {
  const cached = queues.get(month);
  if (cached !== undefined) {
    return cached;
  }
  const id = generation;
  const { startMs, endMs } = monthRange(month);
  const photos: Photo[] = [];
  let cursor: string | null = null;
  do {
    const page = await fetchPhotosInRange(
      startMs,
      endMs,
      MAX_PAGE_SIZE,
      cursor,
    );
    if (id !== generation) {
      return null; // the library changed meanwhile: start over
    }
    photos.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor !== null);

  // The list is complete: forget what is no longer in this month.
  const ids = new Set(photos.map(p => p.id));
  useScanResultsStore.getState().retain(month, ids);

  const records = useScanResultsStore.getState().byMonth[month] ?? {};
  const queue = orderPhotos(photos.filter(p => !isSettled(records[p.id])));
  queues.set(month, queue);
  return queue;
}

/** The next photo to scan, or null when everything is scanned. */
async function nextPhoto(): Promise<{ photo: Photo; month: MonthKey } | null> {
  const months = await loadSummaries();
  const { focus } = useScanStatus.getState();
  for (const month of orderMonths(
    months.map(m => m.month),
    focus,
  )) {
    if (finished.has(month)) {
      continue;
    }
    const queue = await queueFor(month);
    if (queue === null) {
      throw new StaleError();
    }
    const records = useScanResultsStore.getState().byMonth[month] ?? {};
    while (queue.length > 0 && isSettled(records[queue[0]!.id])) {
      queue.shift();
    }
    if (queue.length > 0) {
      return { photo: queue[0]!, month };
    }
    finished.add(month);
  }
  return null;
}

/** The library changed under a fetch: retry from the top. */
class StaleError extends Error {}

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
        publish({ ...blocked, current: null });
        return;
      }
      const id = generation;
      let next: Awaited<ReturnType<typeof nextPhoto>>;
      try {
        next = await nextPhoto();
      } catch (error) {
        if (error instanceof StaleError || id !== generation) {
          continue;
        }
        throw error;
      }
      if (id !== generation || blocker() !== null) {
        continue; // things changed while we looked: decide again
      }
      if (next === null) {
        publish({ phase: 'done', pauseReason: null, current: null });
        return;
      }
      publish({
        phase: 'scanning',
        pauseReason: null,
        current: next.month,
        error: null,
      });
      await activate();
      await scanOne(next.photo, next.month);
      notify(false);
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
    deactivate();
  }
}

// ------------------------------------------------------------ prefetch

/**
 * The next photo's export, started while the model works on the current
 * one, so the model never waits for a photo to be decoded.
 */
let prefetched: PreparedPhoto | null = null;

/** The prefetched export of `photo`, if that's the one; drops any other. */
function takePrefetch(photo: Photo): PreparedPhoto | null {
  const taken = prefetched;
  prefetched = null;
  if (taken !== null && taken.photoId !== photo.id) {
    discardPrepared(taken);
    return null;
  }
  return taken;
}

function dropPrefetch() {
  if (prefetched !== null) {
    discardPrepared(prefetched);
    prefetched = null;
  }
}

/** Starts exporting the photo likely scanned after `photo`. */
function prefetchAfter(photo: Photo, month: MonthKey) {
  const queue = queues.get(month);
  const records = useScanResultsStore.getState().byMonth[month] ?? {};
  const next = queue?.find(p => p.id !== photo.id && !isSettled(records[p.id]));
  if (next !== undefined) {
    prefetched = preparePhoto(next);
  }
}

async function scanOne(photo: Photo, month: MonthKey) {
  const queue = queues.get(month);
  const modelPaths = paths;
  if (modelPaths === null) {
    return;
  }
  const prepared = takePrefetch(photo);
  prefetchAfter(photo, month);
  try {
    const result = await analyzePhoto(photo, modelPaths, {
      // Never alongside a swipe: wait until the finger is off the card.
      hooks: { beforeStep: whenInteractionIdle },
      backend: SCAN_BACKEND,
      prepared,
    });
    useScanResultsStore.getState().put(toAnalyzedRecord(photo, result));
    consecutiveFailures = 0;
    if (queue?.[0]?.id === photo.id) {
      queue.shift();
    }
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
    useScanResultsStore.getState().fail(photo);
    // Retried later, after the rest of its month.
    if (queue?.[0]?.id === photo.id) {
      queue.push(queue.shift()!);
    }
    consecutiveFailures += 1;
    if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
      failurePaused = true;
      publish({ error: appError });
    }
  }
}

// ------------------------------------------------------ service & hold

function progressFor(month: MonthKey | null): ScanProgress {
  if (month === null) {
    return { title: 'Finding clutter', text: '', done: 0, total: 0 };
  }
  const total = summaries?.find(m => m.month === month)?.count ?? 0;
  const records = Object.values(
    useScanResultsStore.getState().byMonth[month] ?? {},
  );
  const now = Date.now();
  let done = 0;
  let found = 0;
  for (const record of records) {
    if (isSettled(record)) {
      done += 1;
    }
    if (isClutter(scoreRecord(record, now))) {
      found += 1;
    }
  }
  return {
    title: `Finding clutter in ${formatMonth(month)}`,
    text: `${Math.min(done, total)} of ${total} photos · ${found} found`,
    done: Math.min(done, total),
    total,
  };
}

function notify(force: boolean) {
  if (!serviceRunning) {
    return;
  }
  const now = Date.now();
  if (!force && now - lastNotificationAt < NOTIFICATION_INTERVAL_MS) {
    return;
  }
  lastNotificationAt = now;
  updateScanService(progressFor(useScanStatus.getState().current));
}

async function startService() {
  if (
    serviceRunning ||
    !appActive ||
    !useSettingsStore.getState().scanInBackground
  ) {
    return;
  }
  await requestScanNotificationsOnce();
  if (!active || !appActive) {
    return; // stopped, or minimized while the permission dialog was up
  }
  serviceRunning = await startScanService(
    progressFor(useScanStatus.getState().current),
  );
  if (serviceRunning && !active) {
    stopScanService(); // stopped while it was starting
    serviceRunning = false;
  }
  if (serviceRunning) {
    startKeepAlive();
  }
}

function stopService() {
  if (serviceRunning) {
    serviceRunning = false;
    stopKeepAlive();
    stopScanService();
  }
  const waiters = keepAliveWaiters;
  keepAliveWaiters = [];
  waiters.forEach(resolve => resolve());
}

async function activate() {
  if (active) {
    return;
  }
  active = true;
  releaseHold = holdClassifier();
  await startService();
}

function deactivate() {
  if (!active) {
    return;
  }
  active = false;
  dropPrefetch();
  stopService();
  releaseHold?.();
  releaseHold = null;
}

// ------------------------------------------------------------ listeners

function onAppStateChange(state: AppStateStatus) {
  const nowActive = state === 'active';
  if (nowActive === appActive) {
    return;
  }
  appActive = nowActive;
  if (appActive && active) {
    // e.g. the service stopped while we were away (Android's time limit).
    startService().catch(() => undefined);
  }
  wake();
}

/** Re-reads the library after a change (also our own deletes). */
function invalidate() {
  generation += 1;
  dropPrefetch();
  summaries = null;
  queues.clear();
  finished.clear();
  pruneDeleted().catch(() => undefined);
  if (canRead) {
    loadSummaries().catch(error =>
      logger.warn('Scan: months reload failed', { error }),
    );
  }
  wake();
}

/**
 * Photos deleted elsewhere (another app, the system) drop out of Review and
 * the deck: the marked ones and every clutter card still waiting. Their
 * months may not be scanned again for a long time, so their stored results
 * can't wait for that to be pruned.
 */
async function pruneDeleted() {
  if (!canRead) {
    return;
  }
  const { marked, kept } = useDecisionsStore.getState();
  const ids = new Set(marked.keys());
  const now = Date.now();
  for (const records of Object.values(useScanResultsStore.getState().byMonth)) {
    for (const record of Object.values(records)) {
      const id = record.photo.id;
      if (
        !kept.has(id) &&
        !ids.has(id) &&
        isClutter(scoreRecord(record, now))
      ) {
        ids.add(id);
      }
    }
  }
  if (ids.size === 0) {
    return;
  }
  const existing = await filterExistingPhotos([...ids]);
  forgetPhotos(new Set([...ids].filter(id => !existing.has(id))));
}

// ------------------------------------------------------------------ API

/** Subscribes to the app, library and service. Idempotent. */
export function startScanEngine(): void {
  if (started) {
    return;
  }
  started = true;
  appActive = AppState.currentState === 'active';
  const appState = AppState.addEventListener('change', onAppStateChange);
  teardown.push(() => appState.remove());
  teardown.push(subscribeToLibraryChanges(invalidate));
  teardown.push(
    subscribeToScanService({
      onPauseRequested: () => pauseScan(),
      onPowerStateChanged: setPower,
      onServiceStopped: reason => {
        logger.warn('Scan service stopped by the system', { reason });
        serviceRunning = false;
        stopKeepAlive();
        wake();
      },
    }),
  );
  getPowerState().then(setPower);
  // Settings that change what the loop may do.
  teardown.push(
    useSettingsStore.subscribe((state, previous) => {
      if (state.scanInBackground !== previous.scanInBackground) {
        if (!state.scanInBackground && serviceRunning) {
          stopService();
        } else if (state.scanInBackground && active) {
          startService().catch(() => undefined);
        }
      }
      if (state.pauseOnLowBattery !== previous.pauseOnLowBattery) {
        powerOverride = null;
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

/** Scans this month first (the one on screen). */
export function setScanFocus(month: MonthKey): void {
  if (useScanStatus.getState().focus !== month) {
    publish({ focus: month });
    wake();
  }
}

export function pauseScan(): void {
  userPaused = true;
  publish({ phase: 'paused', pauseReason: 'user', current: null });
  // The current photo finishes; the loop stops before the next one.
  if (!loopRunning) {
    deactivate();
  }
}

/**
 * The user asked to scan now: resumes after a pause, retries after an error,
 * or overrides the battery pause on screen ("Scan anyway"). A battery concern
 * hidden behind another pause is not overridden: the user was never told.
 */
export function resumeScan(): void {
  userPaused = false;
  const concern = powerConcern();
  if (concern !== null && useScanStatus.getState().pauseReason === concern) {
    powerOverride = concern;
  }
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
  if (!active) {
    return Promise.resolve();
  }
  return new Promise(resolve => keepAliveWaiters.push(resolve));
}

/** Forgets what the engine fetched (e.g. after clearing scan data). */
export function rescanAll(): void {
  invalidate();
}

/** Test-only: back to a fresh engine. */
export function resetScanEngineForTests(): void {
  teardown.splice(0).forEach(fn => fn());
  deactivate();
  started = false;
  paths = null;
  canRead = false;
  userPaused = false;
  failurePaused = false;
  appActive = true;
  power = UNKNOWN_POWER;
  powerOverride = null;
  dropPrefetch();
  loopRunning = false;
  generation = 0;
  consecutiveFailures = 0;
  summaries = null;
  queues.clear();
  finished.clear();
  serviceRunning = false;
  lastNotificationAt = 0;
  keepAliveWaiters = [];
  useScanStatus.setState({
    phase: 'idle',
    pauseReason: null,
    current: null,
    focus: null,
    months: null,
    error: null,
  });
}
