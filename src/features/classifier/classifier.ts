import { AppState } from 'react-native';
import { initLlama, type LlamaContext } from 'llama.rn';

import { AppError, toAppError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { storage } from '@/lib/storage';
import type { ClassifierBackend } from '@/store/useSettingsStore';

import type { ModelPaths } from './modelManifest';
import { CATEGORIES, type ImageCategory, QUESTIONS } from './questions';

/**
 * On-device photo classifier (d1-omni-600M through llama.rn). The only module
 * that touches llama.rn.
 *
 * Memory: the model is loaded only when needed and freed after
 * IDLE_RELEASE_MS without work, or as soon as the app is backgrounded.
 *
 * Speed: with the 'gpu' backend, the model and its vision encoder run on the
 * GPU through OpenCL (Adreno). If that can't load, it falls back to the CPU
 * on its own; `Classification.backend` says which one actually ran.
 * A GPU driver bug can kill the process in native code, where JS can't catch
 * it: a persisted guard notices such a crash on the next run and stays on
 * the CPU from then on (see `resetGpuCrashGuard`).
 *
 * Concurrency: every operation (load, classify, release) runs on one serial
 * queue. A release asked for mid-run therefore waits for the run, and a load
 * can never race a release.
 */

/** Free the model this long after the last classification. */
export const IDLE_RELEASE_MS = 60_000;

/** Decision models this classifier can read images with. */
const SUPPORTED_DECISION_TYPES: ReadonlySet<string> = new Set([
  'lfm2-d1-omni', // d1-omni-600M (current)
  'lfm3-d1', // d1-2B
]);

/**
 * Upper bound of tokens one image becomes. d1-omni-600M was trained with
 * images of at most 896 tokens (tiled), so this is its own limit.
 */
const IMAGE_MAX_TOKENS = 896;

/**
 * d1-omni-600M reads each question as its own prompt (image + that question),
 * and an encoder must see a prompt whole, in one batch. So n_batch / n_ubatch
 * must hold the largest single prompt: IMAGE_MAX_TOKENS plus one question
 * with its criteria (~200 tokens). Measured prompts were 400-720 tokens.
 * Batch size also sets the size of the compute buffers, so it is kept no
 * larger than that. A prompt that doesn't fit fails with "does not fit in
 * one batch" (CLASSIFY_FAILED), never silently.
 */
const BATCH_TOKENS = 1280;
const CONTEXT_PARAMS = {
  n_ctx: BATCH_TOKENS,
  n_batch: BATCH_TOKENS,
  n_ubatch: BATCH_TOKENS,
  use_mmap: true,
  use_mlock: false,
  ctx_shift: false,
} as const;

/** Offload every layer when on the GPU. */
const ALL_LAYERS = 99;

export type ClassifyPhase = 'loading-model' | 'analyzing';

export interface ClassifierOptions {
  paths: ModelPaths;
  /** Requested backend; 'gpu' falls back to the CPU when unavailable. */
  backend: ClassifierBackend;
}

export interface Classification {
  category: {
    /** The most likely category. */
    label: ImageCategory;
    /** 0 when all options are equally likely, 1 when one has all the mass. */
    confidence: number;
    /** Probability per category; they sum to 1. */
    probabilities: Record<ImageCategory, number>;
  };
  /** P(yes) for "is this clutter that can be deleted?". */
  clutterProbability: number;
  /** Tokens read, over all questions (each question re-reads the image). */
  inputTokens: number;
  /** Time spent in the model (excludes loading it). */
  durationMs: number;
  /** Where it actually ran. */
  backend: ClassifierBackend;
}

// ---------------------------------------------------------------- state

interface Loaded {
  context: LlamaContext;
  paths: ModelPaths;
  /** What was asked for (a 'gpu' request may have fallen back to the CPU). */
  requested: ClassifierBackend;
  /** What it runs on. */
  actual: ClassifierBackend;
}

let loaded: Loaded | null = null;

let tail: Promise<void> = Promise.resolve();
let pending = 0;
let idleTimer: ReturnType<typeof setTimeout> | null = null;
let appStateSubscribed = false;

/** Runs `task` after every earlier task settles. */
function enqueue<T>(task: () => Promise<T>): Promise<T> {
  pending += 1;
  clearIdleTimer();
  const result = tail.then(task);
  tail = result.then(settled, settled);
  return result;
}

function settled() {
  pending -= 1;
  if (pending === 0 && loaded !== null) {
    idleTimer = setTimeout(() => {
      idleTimer = null;
      releaseClassifier().catch(() => undefined);
    }, IDLE_RELEASE_MS);
  }
}

function clearIdleTimer() {
  if (idleTimer !== null) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
}

function subscribeToAppState() {
  if (appStateSubscribed) {
    return;
  }
  appStateSubscribed = true;
  // Backgrounded apps holding a lot of memory are the first the system kills.
  AppState.addEventListener('change', state => {
    if (state === 'background' && (loaded !== null || pending > 0)) {
      releaseClassifier().catch(() => undefined);
    }
  });
}

// ------------------------------------------------------------ GPU guard

/**
 * Set while a GPU load or run is in flight, removed when it returns. Still
 * set when the queue is idle means the process died mid-GPU-work.
 */
const GPU_GUARD_KEY = 'classifier.gpuInFlight';

function gpuCrashedBefore(): boolean {
  return storage.getString(GPU_GUARD_KEY) !== undefined;
}

/** Runs native GPU work under the crash guard. */
async function guardGpu<T>(work: () => Promise<T>): Promise<T> {
  storage.set(GPU_GUARD_KEY, String(Date.now()));
  const result = await work(); // a JS-level failure is not a crash: keep it
  storage.remove(GPU_GUARD_KEY);
  return result;
}

/** Lets the GPU be tried again after a crash (dev settings). */
export function resetGpuCrashGuard(): void {
  storage.remove(GPU_GUARD_KEY);
}

// ------------------------------------------------------------ lifecycle

/** The file is not a model this classifier can use: retrying won't help. */
class UnsupportedModelError extends AppError {
  constructor(message: string) {
    super('MODEL_UNAVAILABLE', { message });
  }
}

async function unload(): Promise<void> {
  const current = loaded;
  loaded = null;
  if (current) {
    try {
      await current.context.release();
      logger.info('Classifier model released');
    } catch (error) {
      logger.warn('Classifier model release failed', { error });
    }
  }
}

function isLoadedFor({ paths, backend }: ClassifierOptions): boolean {
  return (
    loaded !== null &&
    loaded.requested === backend &&
    loaded.paths.model === paths.model &&
    loaded.paths.mmproj === paths.mmproj
  );
}

/** Loads the model and its vision projector, on the GPU when `gpu`. */
async function createContext(
  paths: ModelPaths,
  gpu: boolean,
): Promise<LlamaContext> {
  const context = await initLlama({
    model: paths.model,
    ...CONTEXT_PARAMS,
    n_gpu_layers: gpu ? ALL_LAYERS : 0,
  });
  try {
    const decision = context.model.decision;
    if (
      !decision ||
      !SUPPORTED_DECISION_TYPES.has(decision.type) ||
      !decision.imageInput
    ) {
      throw new UnsupportedModelError(
        `Not an image decision model (type: ${decision?.type ?? 'none'}${
          decision?.error ? `, ${decision.error}` : ''
        })`,
      );
    }
    const multimodal = await context.initMultimodal({
      path: paths.mmproj,
      // Vision encoder on the GPU only if the model itself made it there.
      use_gpu: gpu && context.gpu,
      image_max_tokens: IMAGE_MAX_TOKENS,
    });
    if (!multimodal) {
      throw new Error('Vision projector failed to load');
    }
    return context;
  } catch (error) {
    await context.release().catch(() => undefined);
    throw error;
  }
}

/** Queue-only: returns a loaded, verified model for `options`. */
async function ensureLoaded(options: ClassifierOptions): Promise<Loaded> {
  if (loaded !== null && isLoadedFor(options)) {
    return loaded;
  }
  await unload();

  const { paths, backend } = options;
  const startedAt = Date.now();
  let context: LlamaContext;
  try {
    if (backend === 'gpu' && gpuCrashedBefore()) {
      logger.warn('Classifier GPU crashed on an earlier run, using the CPU');
      context = await createContext(paths, false);
    } else if (backend === 'gpu') {
      try {
        context = await guardGpu(() => createContext(paths, true));
      } catch (error) {
        storage.remove(GPU_GUARD_KEY); // failed cleanly in JS, not a crash
        if (error instanceof UnsupportedModelError) {
          throw error;
        }
        logger.warn('Classifier GPU load failed, using the CPU', {
          message: toAppError(error).message,
        });
        context = await createContext(paths, false);
      }
    } else {
      context = await createContext(paths, false);
    }
  } catch (error) {
    throw error instanceof AppError
      ? error
      : new AppError('MODEL_UNAVAILABLE', {
          message: `Model load failed: ${toAppError(error).message}`,
          cause: error,
        });
  }

  const actual: ClassifierBackend = context.gpu ? 'gpu' : 'cpu';
  loaded = { context, paths, requested: backend, actual };
  logger.info('Classifier model loaded', {
    ms: Date.now() - startedAt,
    requested: backend,
    actual,
    // Why OpenCL wasn't used, when it wasn't (empty otherwise).
    reasonNoGPU: context.reasonNoGPU || undefined,
    devices: context.devices,
  });
  return loaded;
}

// ------------------------------------------------------------------ API

/**
 * Classifies one image file (a local path, e.g. from
 * `exportPhotoForAnalysis`). Loads the model first if needed (or reloads it
 * when the backend changed); `onPhase` reports which step is running.
 * Rejects with an AppError.
 */
export function classifyImage(
  imagePath: string,
  options: ClassifierOptions,
  onPhase?: (phase: ClassifyPhase) => void,
): Promise<Classification> {
  subscribeToAppState();
  return enqueue(async () => {
    if (!isLoadedFor(options)) {
      onPhase?.('loading-model');
    }
    const { context, actual } = await ensureLoaded(options);

    onPhase?.('analyzing');
    const startedAt = Date.now();
    let result;
    const decide = () =>
      context.decide({
        state: null,
        images: [imagePath],
        questions: QUESTIONS,
      });
    try {
      result = await (actual === 'gpu' ? guardGpu(decide) : decide());
    } catch (error) {
      storage.remove(GPU_GUARD_KEY); // a rejection is not a crash
      throw new AppError('CLASSIFY_FAILED', {
        message: `decide failed: ${toAppError(error).message}`,
        cause: error,
      });
    }
    const durationMs = Date.now() - startedAt;
    logger.info('Photo classified', {
      ms: durationMs,
      backend: actual,
      inputTokens: result.usage.input_tokens,
    });

    return toClassification(result.answers, {
      inputTokens: result.usage.input_tokens,
      durationMs,
      backend: actual,
    });
  });
}

/**
 * Frees the model. Waits for queued and running classifications first.
 * Safe to call any time (no-op when nothing is loaded).
 */
export function releaseClassifier(): Promise<void> {
  return enqueue(unload);
}

// -------------------------------------------------------------- mapping

/** What native returns for QUESTIONS, typed loosely: it is validated below. */
interface RawAnswers {
  category?: {
    choice?: string;
    confidence?: number;
    probabilities?: Partial<Record<string, number>>;
  };
  is_clutter?: { noul?: number };
}

function probability(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(1, Math.max(0, value))
    : 0;
}

/** Exported for tests. Validates native output instead of trusting it. */
export function toClassification(
  answers: RawAnswers,
  meta: Pick<Classification, 'inputTokens' | 'durationMs' | 'backend'>,
): Classification {
  const { category, is_clutter: clutter } = answers;
  const label = CATEGORIES.find(c => c === category?.choice);
  if (!category || !label || !clutter) {
    throw new AppError('CLASSIFY_FAILED', {
      message: `Unexpected model answer: ${JSON.stringify(answers)}`,
    });
  }
  const probabilities = Object.fromEntries(
    CATEGORIES.map(c => [c, probability(category.probabilities?.[c])]),
  ) as Record<ImageCategory, number>;
  return {
    category: {
      label,
      confidence: probability(category.confidence),
      probabilities,
    },
    clutterProbability: probability(clutter.noul),
    ...meta,
  };
}
