import {
  type CodegenTypes,
  type TurboModule,
  TurboModuleRegistry,
} from 'react-native';

/**
 * Codegen spec for the Kotlin MediaStore module
 * (android/app/src/main/java/com/picwise/app/media/MediaLibraryModule.kt).
 * Changing this file regenerates the native interface on the next Android build.
 * App code must use `src/features/gallery/api/mediaLibrary.ts`, never this directly.
 */

export type NativePhoto = {
  /** MediaStore _ID (stable per device). */
  id: string;
  /** content:// URI, loadable by <Image>. */
  uri: string;
  width: number;
  height: number;
  sizeBytes: number;
  /** Epoch ms: DATE_TAKEN, falling back to DATE_ADDED. */
  takenAt: number;
  mimeType: string;
  /** Album / folder name (e.g. "Camera", "Screenshots"). */
  bucket: string;
  /** File name (e.g. "IMG_20250312_181502.jpg"). */
  name: string;
};

export type NativePhotoPage = {
  items: NativePhoto[];
  /** Opaque keyset cursor for the next page; null when exhausted. */
  nextCursor: string | null;
};

/** Photos taken in one calendar month (device time zone). */
export type NativeMonthSummary = {
  /** "YYYY-MM". */
  month: string;
  count: number;
  totalBytes: number;
};

export type NativeLibraryStats = {
  count: number;
  totalBytes: number;
};

export interface Spec extends TurboModule {
  /** Newest first. Runs off the JS thread. Rejects E_PERMISSION / E_QUERY. */
  getPhotos(limit: number, cursor: string | null): Promise<NativePhotoPage>;
  getLibraryStats(): Promise<NativeLibraryStats>;
  /** Every month that has photos, newest first (by `takenAt`). */
  getMonthSummaries(): Promise<NativeMonthSummary[]>;
  /**
   * Photos whose `takenAt` is in [startMs, endMs), paged like `getPhotos`
   * (recently added first).
   */
  getPhotosInRange(
    startMs: number,
    endMs: number,
    limit: number,
    cursor: string | null,
  ): Promise<NativePhotoPage>;
  /** The subset of `ids` that still exist (and are readable). */
  filterExistingPhotos(ids: string[]): Promise<string[]>;
  /**
   * Moves photos to the system trash (restorable for 30 days) after Android's
   * own confirmation dialog. Resolves true if the user confirmed, false if
   * they cancelled. Rejects E_BUSY / E_NO_ACTIVITY / E_DELETE.
   */
  trashPhotos(ids: string[]): Promise<boolean>;
  /** Permanently deletes photos after Android's confirmation dialog. */
  deletePhotos(ids: string[]): Promise<boolean>;
  /**
   * Decodes a photo (EXIF-rotated, long edge scaled down to `maxDimension`)
   * into a JPEG in the app cache, for on-device analysis. Resolves its
   * absolute path; the caller deletes it with `deleteAnalysisFile`.
   * Rejects E_PERMISSION / E_EXPORT.
   */
  exportPhotoForAnalysis(id: string, maxDimension: number): Promise<string>;
  /** Deletes a file returned by `exportPhotoForAnalysis` (other paths are ignored). */
  deleteAnalysisFile(path: string): Promise<void>;
  /** Fires (debounced) when images are added/removed; payload is epoch ms. */
  readonly onLibraryChanged: CodegenTypes.EventEmitter<number>;
}

export default TurboModuleRegistry.getEnforcing<Spec>('PicwiseMediaLibrary');
