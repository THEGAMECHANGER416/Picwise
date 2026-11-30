import { AppError, type AppErrorCode } from '@/lib/errors';
import NativeMediaLibrary, {
  type NativeLibraryStats,
  type NativePhoto,
  type NativePhotoPage,
} from '@/native/specs/NativeMediaLibrary';

/**
 * The only entry point to the native media module. Keeps native error codes,
 * cursor handling and the codegen types out of features and UI.
 */
export type Photo = NativePhoto;
export type PhotoPage = NativePhotoPage;
export type LibraryStats = NativeLibraryStats;

/** 'trash': restorable for 30 days (Android 11+). 'permanent': gone for good. */
export type RemoveMode = 'trash' | 'permanent';

/** Largest page the native module returns (it clamps larger requests). */
export const MAX_PAGE_SIZE = 500;

/** Native rejection codes (MediaLibraryModule.kt) → app error codes. */
const NATIVE_CODES: Partial<Record<string, AppErrorCode>> = {
  E_PERMISSION: 'PERMISSION_DENIED',
  E_BUSY: 'BUSY',
};

function fromNativeError(error: unknown, fallback: AppErrorCode): AppError {
  const nativeCode = (error as { code?: unknown } | null)?.code;
  const code =
    (typeof nativeCode === 'string' ? NATIVE_CODES[nativeCode] : undefined) ??
    fallback;
  return new AppError(code, {
    message: error instanceof Error ? error.message : String(error),
    cause: error,
  });
}

export async function fetchPhotos(
  limit: number,
  cursor: string | null,
): Promise<PhotoPage> {
  try {
    return await NativeMediaLibrary.getPhotos(limit, cursor);
  } catch (error) {
    throw fromNativeError(error, 'MEDIA_QUERY_FAILED');
  }
}

export async function fetchLibraryStats(): Promise<LibraryStats> {
  try {
    return await NativeMediaLibrary.getLibraryStats();
  } catch (error) {
    throw fromNativeError(error, 'MEDIA_QUERY_FAILED');
  }
}

/**
 * Asks Android to trash/delete photos via its system confirmation dialog.
 * Resolves `true` when the user confirmed, `false` when they cancelled.
 */
export async function removePhotos(
  ids: readonly string[],
  mode: RemoveMode,
): Promise<boolean> {
  if (ids.length === 0) {
    return false;
  }
  try {
    const list = [...ids];
    return await (mode === 'trash'
      ? NativeMediaLibrary.trashPhotos(list)
      : NativeMediaLibrary.deletePhotos(list));
  } catch (error) {
    throw fromNativeError(error, 'DELETE_FAILED');
  }
}

/** Debounced (native side) library-change notifications. Returns unsubscribe. */
export function subscribeToLibraryChanges(listener: () => void): () => void {
  const subscription = NativeMediaLibrary.onLibraryChanged(() => listener());
  return () => subscription.remove();
}
