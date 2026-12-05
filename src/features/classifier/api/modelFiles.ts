import { AppError, type AppErrorCode } from '@/lib/errors';
import NativeModelStore, {
  type NativeModelFile,
  type NativeModelStatus,
} from '@/native/specs/NativeModelStore';

import { MODEL_FILES, type ModelPaths, modelPathsIn } from '../modelManifest';

/**
 * The only entry point to the native model downloader. Keeps native error
 * codes, the manifest hand-off and the codegen types out of features and UI.
 */
export type ModelState =
  | 'absent'
  | 'downloading'
  | 'verifying'
  | 'ready'
  | 'failed';

export interface ModelStatus {
  state: ModelState;
  downloadedBytes: number;
  totalBytes: number;
  /** Paused by the system until a network is available. */
  waitingForNetwork: boolean;
  /** Set when state is 'failed'. */
  error: AppError | null;
  /** Set when state is 'ready'. */
  paths: ModelPaths | null;
}

/** Native rejection / failure codes (ModelStoreModule.kt) → app error codes. */
const NATIVE_CODES: Partial<Record<string, AppErrorCode>> = {
  E_NO_SPACE: 'INSUFFICIENT_STORAGE',
  E_DOWNLOAD: 'MODEL_DOWNLOAD_FAILED',
  E_CHECKSUM: 'MODEL_DOWNLOAD_FAILED',
  E_STORAGE: 'MODEL_DOWNLOAD_FAILED',
};

const STATES: ReadonlySet<string> = new Set<ModelState>([
  'absent',
  'downloading',
  'verifying',
  'ready',
  'failed',
]);

function errorForCode(nativeCode: string | null, cause?: unknown): AppError {
  const code =
    (nativeCode ? NATIVE_CODES[nativeCode] : undefined) ??
    'MODEL_DOWNLOAD_FAILED';
  return new AppError(code, {
    message:
      cause instanceof Error ? cause.message : `Model store: ${nativeCode}`,
    cause,
  });
}

function fromNativeError(error: unknown): AppError {
  const nativeCode = (error as { code?: unknown } | null)?.code;
  return errorForCode(
    typeof nativeCode === 'string' ? nativeCode : null,
    error,
  );
}

/** What native needs from the manifest (no roles). */
const NATIVE_FILES: NativeModelFile[] = MODEL_FILES.map(
  ({ fileName, url, sha256, sizeBytes }) => ({
    fileName,
    url,
    sha256,
    sizeBytes,
  }),
);

function toStatus(native: NativeModelStatus): ModelStatus {
  const known: ModelState = STATES.has(native.state)
    ? (native.state as ModelState)
    : 'absent';
  const directory = native.directory;
  // 'ready' is only usable with a directory to load from.
  const state = known === 'ready' && directory === null ? 'absent' : known;
  return {
    state,
    downloadedBytes: native.downloadedBytes,
    totalBytes: native.totalBytes,
    waitingForNetwork: native.waitingForNetwork,
    error: state === 'failed' ? errorForCode(native.errorCode) : null,
    paths: state === 'ready' && directory ? modelPathsIn(directory) : null,
  };
}

export async function getModelStatus(): Promise<ModelStatus> {
  try {
    return toStatus(await NativeModelStore.getStatus(NATIVE_FILES));
  } catch (error) {
    throw fromNativeError(error);
  }
}

export async function startModelDownload(): Promise<void> {
  try {
    await NativeModelStore.startDownload(NATIVE_FILES);
  } catch (error) {
    throw fromNativeError(error);
  }
}

export async function cancelModelDownload(): Promise<void> {
  try {
    await NativeModelStore.cancelDownload();
  } catch (error) {
    throw fromNativeError(error);
  }
}

export async function deleteModelFiles(): Promise<void> {
  try {
    await NativeModelStore.deleteModel();
  } catch (error) {
    throw fromNativeError(error);
  }
}

/** False when unknown: the warning is a courtesy, never a blocker. */
export async function isOnMeteredNetwork(): Promise<boolean> {
  try {
    return await NativeModelStore.isActiveNetworkMetered();
  } catch {
    return false;
  }
}
