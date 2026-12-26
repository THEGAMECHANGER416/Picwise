import {
  deleteAnalysisFile,
  exportPhotoForAnalysis,
  type Photo,
} from '@/features/gallery/api/mediaLibrary';
import {
  type ClassifierBackend,
  useSettingsStore,
} from '@/store/useSettingsStore';

import {
  type Classification,
  type ClassifyHooks,
  classifyImage,
} from './classifier';
import { IMAGE_SIZES } from './imageSizes';
import type { ModelPaths } from './modelManifest';
import { buildPhotoContext } from './photoContext';

/**
 * A photo whose downscaled copy is being exported ahead of its analysis
 * (preparePhoto), so the background scan decodes the next photo while the
 * model works on the current one.
 */
export interface PreparedPhoto {
  readonly photoId: string;
  readonly maxDimension: number;
  readonly file: Promise<string>;
}

function exportSize(): number {
  return IMAGE_SIZES[useSettingsStore.getState().classifierImageSize]
    .maxDimension;
}

/** Starts exporting `photo` now; hand the result to analyzePhoto. */
export function preparePhoto(photo: Photo): PreparedPhoto {
  const maxDimension = exportSize();
  const file = exportPhotoForAnalysis(photo.id, maxDimension);
  // A failure surfaces when the photo is analyzed (or not at all).
  file.catch(() => undefined);
  return { photoId: photo.id, maxDimension, file };
}

/** A prepared photo that won't be analyzed: deletes its file. */
export function discardPrepared(prepared: PreparedPhoto): void {
  prepared.file.then(deleteAnalysisFile, () => undefined);
}

export interface AnalyzeOptions {
  hooks?: ClassifyHooks;
  /** Overrides the setting (the background scan picks its own). */
  backend?: ClassifierBackend;
  /** Its export, started earlier (used only if it is this photo's). */
  prepared?: PreparedPhoto | null;
}

/**
 * One photo, end to end: a downscaled copy is exported natively (fewer pixels
 * = fewer tokens = faster), classified, and the copy deleted again. Shared by
 * the viewer's "Analyze" and the background scan. Rejects with an AppError.
 */
export async function analyzePhoto(
  photo: Photo,
  paths: ModelPaths,
  { hooks, backend, prepared }: AnalyzeOptions = {},
): Promise<Classification> {
  const settings = useSettingsStore.getState();
  const imageSize = settings.classifierImageSize;
  const maxDimension = exportSize();
  const usable =
    prepared != null &&
    prepared.photoId === photo.id &&
    prepared.maxDimension === maxDimension;
  if (prepared != null && !usable) {
    discardPrepared(prepared);
  }
  let file: string | null = null;
  try {
    await hooks?.beforeStep?.();
    file = await (usable
      ? prepared.file
      : exportPhotoForAnalysis(photo.id, maxDimension));
    return await classifyImage(
      file,
      buildPhotoContext(photo, Date.now()),
      {
        paths,
        backend: backend ?? settings.classifierBackend,
        imageSize,
      },
      hooks,
    );
  } finally {
    if (file !== null) {
      await deleteAnalysisFile(file);
    }
  }
}
