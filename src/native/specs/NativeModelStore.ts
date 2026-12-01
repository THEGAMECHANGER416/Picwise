import { type TurboModule, TurboModuleRegistry } from 'react-native';

/**
 * Codegen spec for the Kotlin model downloader
 * (android/app/src/main/java/com/picwise/app/models/ModelStoreModule.kt).
 * Changing this file regenerates the native interface on the next Android build.
 * App code must use `src/features/classifier/api/modelFiles.ts`, never this directly.
 *
 * The manifest (which files, their hashes and sizes) lives in JS and is passed
 * to every call; native only remembers the system download ids.
 */

export type NativeModelFile = {
  /** Final file name inside the models directory (e.g. "d1-omni-600M-Q8_0.gguf"). */
  fileName: string;
  /** HTTPS URL, pinned to a repository revision. */
  url: string;
  /** Lowercase hex SHA-256 the finished download must match. */
  sha256: string;
  sizeBytes: number;
};

export type NativeModelStatus = {
  /** 'absent' | 'downloading' | 'verifying' | 'ready' | 'failed' */
  state: string;
  downloadedBytes: number;
  totalBytes: number;
  /** Set when state is 'failed': E_DOWNLOAD / E_NO_SPACE / E_CHECKSUM / E_STORAGE. */
  errorCode: string | null;
  /** Downloading, but paused by the system until a network is available. */
  waitingForNetwork: boolean;
  /** Absolute directory holding the files; set when state is 'ready'. */
  directory: string | null;
};

export interface Spec extends TurboModule {
  /** Never rejects for download problems: those are reported as state 'failed'. */
  getStatus(files: NativeModelFile[]): Promise<NativeModelStatus>;
  /**
   * Queues the missing files with Android's DownloadManager (continues while
   * the app is closed). No-op while a download is already running.
   * Rejects E_NO_SPACE / E_STORAGE / E_DOWNLOAD.
   */
  startDownload(files: NativeModelFile[]): Promise<void>;
  /** Stops the download and removes partial files. */
  cancelDownload(): Promise<void>;
  /** Cancels any download and deletes every model file. */
  deleteModel(): Promise<void>;
  /** True on mobile data or a metered hotspot. */
  isActiveNetworkMetered(): Promise<boolean>;
}

export default TurboModuleRegistry.getEnforcing<Spec>('PicwiseModelStore');
