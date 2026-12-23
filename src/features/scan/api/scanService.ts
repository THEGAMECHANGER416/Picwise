import { Platform } from 'react-native';
import { requestNotifications, RESULTS } from 'react-native-permissions';

import { logger } from '@/lib/logger';
import { storage } from '@/lib/storage';
import NativeScanService, {
  type NativePowerState,
  type NativeScanProgress,
} from '@/native/specs/NativeScanService';

/**
 * The only entry point to the native scan service. Everything here is
 * fail-soft: the service only lets a scan survive being minimized, so a
 * failure here must never stop the scan itself.
 */
export type PowerState = NativePowerState;
export type ScanProgress = NativeScanProgress;

/** Resolves false when Android refused to start it. */
export async function startScanService(
  progress: ScanProgress,
): Promise<boolean> {
  try {
    return await NativeScanService.startService(progress);
  } catch (error) {
    logger.warn('Scan service failed to start', { error });
    return false;
  }
}

export function updateScanService(progress: ScanProgress): void {
  try {
    NativeScanService.updateProgress(progress);
  } catch (error) {
    logger.warn('Scan notification update failed', { error });
  }
}

export function stopScanService(): void {
  try {
    NativeScanService.stopService();
  } catch (error) {
    logger.warn('Scan service failed to stop', { error });
  }
}

export function startKeepAlive(): void {
  try {
    NativeScanService.startKeepAlive();
  } catch (error) {
    logger.warn('Scan keep-alive failed to start', { error });
  }
}

export function stopKeepAlive(): void {
  try {
    NativeScanService.stopKeepAlive();
  } catch (error) {
    logger.warn('Scan keep-alive failed to stop', { error });
  }
}

const UNKNOWN_POWER: PowerState = {
  batteryLevel: -1,
  charging: false,
  powerSave: false,
};

export async function getPowerState(): Promise<PowerState> {
  try {
    return await NativeScanService.getPowerState();
  } catch (error) {
    logger.warn('Power state unavailable', { error });
    return UNKNOWN_POWER;
  }
}

export interface ScanServiceListeners {
  onPauseRequested: () => void;
  onPowerStateChanged: (state: PowerState) => void;
  onServiceStopped: (reason: string) => void;
}

/** Returns unsubscribe. */
export function subscribeToScanService(
  listeners: ScanServiceListeners,
): () => void {
  const subscriptions = [
    NativeScanService.onPauseRequested(() => listeners.onPauseRequested()),
    NativeScanService.onPowerStateChanged(listeners.onPowerStateChanged),
    NativeScanService.onServiceStopped(listeners.onServiceStopped),
  ];
  return () => subscriptions.forEach(s => s.remove());
}

const NOTIFICATIONS_ASKED_KEY = 'scan.notificationsAsked';

/**
 * Asks once (Android 13+) to show the scan's progress notification. Denied
 * is fine: the service still runs, its notification is just hidden.
 */
export async function requestScanNotificationsOnce(): Promise<void> {
  if (
    Platform.OS !== 'android' ||
    (Platform.Version as number) < 33 ||
    storage.getString(NOTIFICATIONS_ASKED_KEY) !== undefined
  ) {
    return;
  }
  storage.set(NOTIFICATIONS_ASKED_KEY, String(Date.now()));
  try {
    const { status } = await requestNotifications([]);
    logger.info('Scan notifications', { granted: status === RESULTS.GRANTED });
  } catch (error) {
    logger.warn('Notification permission request failed', { error });
  }
}
