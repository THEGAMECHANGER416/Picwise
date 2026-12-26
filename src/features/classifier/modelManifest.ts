/**
 * The on-device model: LiquidAI d1-omni-600M, a "system one" decision model
 * (587M parameters, built on the LFM2.5-Encoder-350M) that answers typed
 * questions in one forward pass, without generating tokens.
 * License: LFM Open License v1.0.
 *
 * Chosen over d1-2B for speed and memory on phones (~670 MB vs 1.3 GB, about
 * 4x less compute). Trade-off: its image answers are the raw softmax, not
 * calibrated like d1-2B's, so treat the percentages as relative, not exact.
 *
 * Files are pinned to one repository revision and verified by SHA-256 after
 * download, so a changed or tampered upload can never be loaded.
 * To upgrade: bump the revision, then update names, sizes and hashes from
 * https://huggingface.co/api/models/LiquidAI/d1-omni-600M-GGUF/tree/<revision>
 * Files no longer in this list (e.g. the d1-2B ones of earlier builds) are
 * deleted by the native side, so an upgrade frees their space.
 */

export const MODEL_NAME = 'd1-omni-600M';
export const MODEL_REPO = 'LiquidAI/d1-omni-600M-GGUF';
export const MODEL_REVISION = '8eb2d2a1c5404bba8a34a88bd8e159c242197d51';

export type ModelFileRole = 'model' | 'mmproj';

export interface ModelFile {
  role: ModelFileRole;
  fileName: string;
  url: string;
  sha256: string;
  sizeBytes: number;
}

function file(
  role: ModelFileRole,
  fileName: string,
  sizeBytes: number,
  sha256: string,
): ModelFile {
  return {
    role,
    fileName,
    url: `https://huggingface.co/${MODEL_REPO}/resolve/${MODEL_REVISION}/${fileName}`,
    sha256,
    sizeBytes,
  };
}

export const MODEL_FILES: readonly ModelFile[] = [
  // Decision trunk, 8-bit (the smallest quantization published). Q8_0 runs
  // on both the CPU and the OpenCL (Adreno GPU) backends.
  file(
    'model',
    'd1-omni-600M-Q8_0.gguf',
    407_207_584,
    'cd94463f4cac9c700ec6750df8df005bb6846de410e159d1f5e985e1171693d3',
  ),
  // Media projector (vision + audio encoders; only vision is used).
  file(
    'mmproj',
    'mmproj-d1-omni-600M-Q8_0.gguf',
    262_791_232,
    'df887978550cdbb45f0f57d7b436a0f844689f9f561395a144ced500606c3a89',
  ),
];

export const MODEL_TOTAL_BYTES = MODEL_FILES.reduce(
  (sum, f) => sum + f.sizeBytes,
  0,
);

export interface ModelPaths {
  model: string;
  mmproj: string;
}

/** Absolute paths of the model files inside `directory`. */
export function modelPathsIn(directory: string): ModelPaths {
  const pathOf = (role: ModelFileRole) => {
    const match = MODEL_FILES.find(f => f.role === role);
    if (!match) {
      throw new Error(`Model manifest has no ${role} file`);
    }
    return `${directory}/${match.fileName}`;
  };
  return { model: pathOf('model'), mmproj: pathOf('mmproj') };
}
