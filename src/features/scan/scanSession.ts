import { clutterConfig } from '@/config/clutterConfig';
import { holdClassifier } from '@/features/classifier/classifier';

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
 * What a running scan holds on to: the loaded AI model, and, once the user
 * asks for it, the foreground service with its notification and the headless
 * task that keep it alive while the app is minimized.
 */
export interface ScanSession {
  isActive: () => boolean;
  isServiceRunning: () => boolean;
  /** Takes hold of everything. No-op while active. */
  begin: () => Promise<void>;
  /** Lets go of everything. No-op while inactive. */
  end: () => void;
  /**
   * The user asked to keep this scan going in the background: starts the
   * service. Lasts until the scan stops; the next one needs a new request.
   */
  requestBackground: () => Promise<void>;
  /**
   * Starts a service that was asked for but couldn't start yet: the
   * notification permission dialog pauses the app, and with it the scan.
   */
  ensureService: () => Promise<void>;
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
  onServiceChange,
}: {
  isAppActive: () => boolean;
  progress: () => ScanProgress;
  onServiceChange: (running: boolean) => void;
}): ScanSession {
  let active = false;
  let serviceRunning = false;
  /** Asked for by the user, for this scan. */
  let requested = false;
  let starting: Promise<void> | null = null;
  let releaseHold: (() => void) | null = null;
  let lastNotificationAt = 0;
  /** The keep-alive headless task(s), resolved when the scan stops. */
  let waiters: (() => void)[] = [];

  function setServiceRunning(running: boolean) {
    if (serviceRunning !== running) {
      serviceRunning = running;
      onServiceChange(running);
    }
  }

  /** One start at a time: the app coming back can overlap a first try. */
  function ensureService(): Promise<void> {
    starting ??= startService().finally(() => {
      starting = null;
    });
    return starting;
  }

  async function startService() {
    if (
      !requested ||
      !active ||
      serviceRunning ||
      !isAppActive() // Android 12+ refuses to start one from the background
    ) {
      return;
    }
    await requestScanNotificationsOnce();
    if (!active || !isAppActive()) {
      return; // stopped, or minimized while the permission dialog was up
    }
    const started = await startScanService(progress());
    if (!started) {
      requested = false; // refused: the user can ask again
    } else if (!active) {
      stopScanService(); // stopped while it was starting
    } else {
      setServiceRunning(true);
      startKeepAlive();
    }
  }

  function stopService() {
    if (serviceRunning) {
      requested = false;
      setServiceRunning(false);
      stopKeepAlive();
      stopScanService();
    } else if (isAppActive()) {
      // Otherwise the permission dialog may be up: see ensureService.
      requested = false;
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
    requestBackground: () => {
      requested = true;
      return ensureService();
    },
    ensureService,
    serviceStopped: () => {
      requested = false;
      setServiceRunning(false);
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
