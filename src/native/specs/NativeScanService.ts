import {
  type CodegenTypes,
  type TurboModule,
  TurboModuleRegistry,
} from 'react-native';

/**
 * Codegen spec for the Kotlin scan service
 * (android/app/src/main/java/com/picwise/app/scan/ScanServiceModule.kt).
 * Changing this file regenerates the native interface on the next Android build.
 * App code must use `src/features/scan/api/scanService.ts`, never this directly.
 */

export type NativePowerState = {
  /** 0–100, or -1 when unknown. */
  batteryLevel: number;
  /** Plugged in, even when the battery isn't filling (e.g. an 80% limit). */
  charging: boolean;
  /** Battery Saver is on. */
  powerSave: boolean;
  /** The screen is on (PowerManager.isInteractive). */
};

export type NativeScanProgress = {
  title: string;
  text: string;
  done: number;
  /** 0 shows an indeterminate bar. */
  total: number;
};

export interface Spec extends TurboModule {
  /**
   * Starts the foreground service (ongoing notification), which keeps the
   * process at foreground priority while the app is minimized. Resolves false
   * when Android refuses (e.g. the app is not visible). Idempotent.
   */
  startService(progress: NativeScanProgress): Promise<boolean>;
  /** Updates the notification (no-op when the service isn't running). */
  updateProgress(progress: NativeScanProgress): void;
  /** Stops the service and removes the notification. Idempotent. */
  stopService(): void;
  /**
   * Starts the 'PicwiseScanKeepAlive' headless JS task, which keeps JS timers
   * running while the app is in the background. Idempotent.
   */
  startKeepAlive(): void;
  /** Finishes the keep-alive task. Idempotent. */
  stopKeepAlive(): void;
  getPowerState(): Promise<NativePowerState>;
  /** The notification's "Pause" action was tapped. */
  readonly onPauseRequested: CodegenTypes.EventEmitter<number>;
  /** Battery level, charging or Battery Saver changed. */
  readonly onPowerStateChanged: CodegenTypes.EventEmitter<NativePowerState>;
  /** Android stopped the service (its daily time limit, Android 15+). */
  readonly onServiceStopped: CodegenTypes.EventEmitter<string>;
}

export default TurboModuleRegistry.getEnforcing<Spec>('PicwiseScanService');
