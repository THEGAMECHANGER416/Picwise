import { clutterConfig } from '@/config/clutterConfig';
import { holdClassifier } from '@/features/classifier/classifier';
import { useSettingsStore } from '@/store/useSettingsStore';

import {
  requestScanNotificationsOnce,
  type ScanProgress,
  startKeepAlive,
  startScanService,
  stopKeepAlive,
  stopScanService,
  updateScanService,
} from './api/scanService';

/**
 * What a running scan holds on to: the loaded AI model, and (when allowed)
 * the foreground service with its notification and the headless task that
 * keep it alive while the app is minimized.
 */
export interface ScanSession {
  isActive: () => boolean;
  isServiceRunning: () => boolean;
  /** Takes hold of everything. No-op while active. */
  begin: () => Promise<void>;
  /** Lets go of everything. No-op while inactive. */
  end: () => void;
  /** (Re)starts the service when a scan runs without one. */
  ensureService: () => Promise<void>;
  stopService: () => void;
  /** Android stopped the service by itself. */
  serviceStopped: () => void;
  /** Refreshes the notification, at most every `notificationEveryMs`. */
  refreshNotification: () => void;
  /** Resolves when the service stops (at once without a running scan). */
  untilStopped: () => Promise<void>;
}

export function createScanSession({
  isAppActive,
  progress,
}: {
  isAppActive: () => boolean;
  progress: () => ScanProgress;
}): ScanSession {
  let active = false;
  let serviceRunning = false;
  let releaseHold: (() => void) | null = null;
  let lastNotificationAt = 0;
  /** The keep-alive headless task(s), resolved when the scan stops. */
  let waiters: (() => void)[] = [];

  async function ensureService() {
    if (
      !active ||
      serviceRunning ||
      !isAppActive() || // Android 12+ refuses to start one from the background
      !useSettingsStore.getState().scanInBackground
    ) {
      return;
    }
    await requestScanNotificationsOnce();
    if (!active || !isAppActive()) {
      return; // stopped, or minimized while the permission dialog was up
    }
    serviceRunning = await startScanService(progress());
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
    const waiting = waiters;
    waiters = [];
    waiting.forEach(resolve => resolve());
  }

  return {
    isActive: () => active,
    isServiceRunning: () => serviceRunning,
    begin: async () => {
      if (active) {
        return;
      }
      active = true;
      releaseHold = holdClassifier();
      await ensureService();
    },
    end: () => {
      if (!active) {
        return;
      }
      active = false;
      stopService();
      releaseHold?.();
      releaseHold = null;
    },
    ensureService,
    stopService,
    serviceStopped: () => {
      serviceRunning = false;
      stopKeepAlive();
    },
    refreshNotification: () => {
      const now = Date.now();
      if (
        !serviceRunning ||
        now - lastNotificationAt < clutterConfig.scan.notificationEveryMs
      ) {
        return;
      }
      lastNotificationAt = now;
      updateScanService(progress());
    },
    untilStopped: () =>
      active
        ? new Promise(resolve => waiters.push(resolve))
        : Promise.resolve(),
  };
}
