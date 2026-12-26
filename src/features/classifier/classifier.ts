import { AppState } from 'react-native';
import { type DecisionQuestions, initLlama, type LlamaContext } from 'llama.rn';

import { AppError, toAppError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { storage } from '@/lib/storage';
import type {
  ClassifierBackend,
  ClassifierImageSize,
} from '@/store/useSettingsStore';

import { type ClutterResult, pickKind, scoreClutter } from './clutterScore';
import { IMAGE_SIZES } from './imageSizes';
import { inferenceCores } from './inferenceCores';
import type { ModelPaths } from './modelManifest';
import type { PhotoContext } from './photoContext';
import {
  type Content,
  CONTENT_QUESTION,
  DETAIL_QUESTIONS,
  type ImageKind,
  KINDS,
  PHOTO_QUALITIES,
  type PhotoQuality,
  type Subtype,
  subtypesOf,
} from './questions';

/**
 * On-device photo classifier (d1-omni-600M through llama.rn). The only module
 * that touches llama.rn.
 *
 * Memory: the model is loaded only when needed and freed after
 * IDLE_RELEASE_MS without work, or as soon as the app is backgrounded,
 * unless a background scan holds it (`holdClassifier`).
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
 * Room for the text of one prompt: chat template, the photo's details
 * (~50 tokens) and one question with its criteria (~150 tokens).
 */
const TEXT_TOKENS = 512;

/**
 * d1-omni-600M reads each question as its own prompt (image + that question),
 * and an encoder must see a prompt whole, in one batch. So n_batch / n_ubatch
 * must hold the largest single prompt: the image plus TEXT_TOKENS. Batch
 * size also sets the size of the compute buffers, so a smaller image also
 * means less memory. A prompt that doesn't fit fails with "does not fit in
 * one batch" (CLASSIFY_FAILED), never silently.
 */
function contextParams(imageSize: ClassifierImageSize) {
  const batch = IMAGE_SIZES[imageSize].maxTokens + TEXT_TOKENS;
  return {
    n_ctx: batch,
    n_batch: batch,
    n_ubatch: batch,
    use_mmap: true,
    use_mlock: false,
    ctx_shift: false,
  } as const;
}

/** Whether the model also gets the photo's details as text (see decide). */
const SEND_DETAILS_TO_MODEL = false;

/** Offload every layer when on the GPU. */
const ALL_LAYERS = 99;

export type ClassifyPhase = 'loading-model' | 'analyzing';

export interface ClassifyHooks {
  /** Which step is running. */
  onPhase?: (phase: ClassifyPhase) => void;
  /**
   * Awaited before each model step: the background scan waits here while
   * the user is touching a card, so a drag never shares the device with it.
   */
  beforeStep?: () => Promise<void>;
}

export interface ClassifierOptions {
  paths: ModelPaths;
  /** Requested backend; 'gpu' falls back to the CPU when unavailable. */
  backend: ClassifierBackend;
  /** Must match the size the image was exported at (IMAGE_SIZES). */
  imageSize: ClassifierImageSize;
}

export interface Classification {
  /** Camera photo, screenshot, graphic or document (level 1). */
  kind: {
    label: ImageKind;
    /** After the file-name / album nudge; they sum to 1. */
    probabilities: Record<ImageKind, number>;
    /** The model's own answer, before the nudge. */
    modelProbabilities: Record<ImageKind, number>;
  };
  /** What is in it, from the options of `kind` (level 2). */
  subtype: {
    label: Subtype;
    probability: number;
    /** Every option of `kind`; they sum to 1. */
    probabilities: Partial<Record<Subtype, number>>;
  };
  /** Camera photos only: how well it was taken; null for other kinds. */
  quality: {
    label: PhotoQuality;
    probabilities: Record<PhotoQuality, number>;
  } | null;
  /** Scored from the answers above and the photo's details. */
  clutter: ClutterResult;
  /** Tokens read, over all questions (each question re-reads the image). */
  inputTokens: number;
  /** Time spent in the model (excludes loading it). */
  durationMs: number;
  /** Where it actually ran. */
  backend: ClassifierBackend;
  /** The image size it read. */
  imageSize: ClassifierImageSize;
}

// ---------------------------------------------------------------- state

interface Loaded {
  context: LlamaContext;
  paths: ModelPaths;
  /** What was asked for (a 'gpu' request may have fallen back to the CPU). */
  requested: ClassifierBackend;
  /** What it runs on. */
  actual: ClassifierBackend;
  imageSize: ClassifierImageSize;
}

let loaded: Loaded | null = null;

let tail: Promise<void> = Promise.resolve();
let pending = 0;
let idleTimer: ReturnType<typeof setTimeout> | null = null;
let appStateSubscribed = false;
/** Holders that keep the model loaded in the background (holdClassifier). */
let holds = 0;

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
    if (state === 'background' && holds === 0) {
      releaseIfInUse();
    }
  });
}

function releaseIfInUse() {
  if (loaded !== null || pending > 0) {
    releaseClassifier().catch(() => undefined);
  }
}

/**
 * Keeps the model loaded while the app is in the background (the background
 * scan, which runs under a foreground service). The idle release still
 * applies. Returns the release function; calling it twice is harmless.
 */
export function holdClassifier(): () => void {
  subscribeToAppState();
  holds += 1;
  let held = true;
  return () => {
    if (!held) {
      return;
    }
    held = false;
    holds -= 1;
    if (holds === 0 && AppState.currentState === 'background') {
      releaseIfInUse();
    }
  };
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

function isLoadedFor({
  paths,
  backend,
  imageSize,
}: ClassifierOptions): boolean {
  return (
    loaded !== null &&
    loaded.requested === backend &&
    loaded.imageSize === imageSize &&
    loaded.paths.model === paths.model &&
    loaded.paths.mmproj === paths.mmproj
  );
}

/** Loads the model and its vision projector, on the GPU when `gpu`. */
async function createContext(
  { paths, imageSize }: ClassifierOptions,
  gpu: boolean,
): Promise<LlamaContext> {
  const cores = inferenceCores();
  const context = await initLlama({
    model: paths.model,
    ...contextParams(imageSize),
    n_gpu_layers: gpu ? ALL_LAYERS : 0,
    // Off the cores the UI runs on, so swiping stays smooth.
    ...(cores && {
      n_threads: cores.threads,
      cpu_mask: cores.mask,
      cpu_strict: true,
    }),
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
      image_max_tokens: IMAGE_SIZES[imageSize].maxTokens,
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

  const { backend, imageSize } = options;
  const startedAt = Date.now();
  let context: LlamaContext;
  try {
    if (backend === 'gpu' && gpuCrashedBefore()) {
      logger.warn('Classifier GPU crashed on an earlier run, using the CPU');
      context = await createContext(options, false);
    } else if (backend === 'gpu') {
      try {
        context = await guardGpu(() => createContext(options, true));
      } catch (error) {
        storage.remove(GPU_GUARD_KEY); // failed cleanly in JS, not a crash
        if (error instanceof UnsupportedModelError) {
          throw error;
        }
        logger.warn('Classifier GPU load failed, using the CPU', {
          message: toAppError(error).message,
        });
        context = await createContext(options, false);
      }
    } else {
      context = await createContext(options, false);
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
  loaded = {
    context,
    paths: options.paths,
    requested: backend,
    actual,
    imageSize,
  };
  logger.info('Classifier model loaded', {
    ms: Date.now() - startedAt,
    requested: backend,
    actual,
    imageSize,
    // Why OpenCL wasn't used, when it wasn't (empty otherwise).
    reasonNoGPU: context.reasonNoGPU || undefined,
    devices: context.devices,
  });
  return loaded;
}

// ------------------------------------------------------------------ API

/**
 * Classifies one image file (a local path, e.g. from
 * `exportPhotoForAnalysis`), with the photo's details as context:
 *   1. what it shows, which gives its kind (camera photo, screenshot,
 *      graphic, document) and what is in a camera photo;
 *   2. the subtype, from the options of the kind picked in 1, or how well a
 *      camera photo was taken.
 * Both stages run in one queued task, so the model can't be released between
 * them. Loads the model first if needed (or reloads it when the backend
 * changed); see ClassifyHooks. Rejects with an AppError.
 */
export function classifyImage(
  imagePath: string,
  photo: PhotoContext,
  options: ClassifierOptions,
  { onPhase, beforeStep }: ClassifyHooks = {},
): Promise<Classification> {
  subscribeToAppState();
  return enqueue(async () => {
    if (!isLoadedFor(options)) {
      onPhase?.('loading-model');
    }
    const { context, actual } = await ensureLoaded(options);

    onPhase?.('analyzing');
    /** Time in the model only (not waiting in beforeStep). */
    let durationMs = 0;
    const decide = async <Q extends DecisionQuestions>(questions: Q) => {
      await beforeStep?.();
      const startedAt = Date.now();
      const run = () =>
        context.decide({
          // The image only. Given the file name and album as text, the model
          // matched words ("Screenshot_…") instead of looking at the image:
          // nearly everything came out a screenshot. The details are used by
          // the scoring rules instead (pickKind, scoreClutter).
          state: SEND_DETAILS_TO_MODEL ? photo.state : null,
          images: [imagePath],
          questions,
        });
      try {
        return await (actual === 'gpu' ? guardGpu(run) : run());
      } catch (error) {
        storage.remove(GPU_GUARD_KEY); // a rejection is not a crash
        throw new AppError('CLASSIFY_FAILED', {
          message: `decide failed: ${toAppError(error).message}`,
          cause: error,
        });
      } finally {
        durationMs += Date.now() - startedAt;
      }
    };

    const stage1 = await decide(CONTENT_QUESTION);
    const modelKinds = kindProbabilities(stage1.answers);
    const kind = pickKind(modelKinds, photo.hints);
    const stage2 = await decide(DETAIL_QUESTIONS[kind.label]);

    const inputTokens = stage1.usage.input_tokens + stage2.usage.input_tokens;
    logger.info('Photo classified', {
      imageSize: options.imageSize,
      ms: durationMs,
      backend: actual,
      inputTokens,
      // The model's raw answers, to tune the questions on real photos.
      content: stage1.answers.content?.probabilities,
      subtype: (stage2.answers as RawStage2).subtype?.probabilities,
    });

    return toClassification(
      {
        stage1: stage1.answers,
        stage2: stage2.answers,
        kind,
        photo,
      },
      {
        inputTokens,
        durationMs,
        backend: actual,
        imageSize: options.imageSize,
      },
    );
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

/** What native returns, typed loosely: it is validated below. */
interface RawChoice {
  choice?: string;
  probabilities?: Partial<Record<string, number>>;
}
interface RawStage1 {
  content?: RawChoice;
}
interface RawStage2 {
  /** Every kind but camera photos (theirs comes from stage 1). */
  subtype?: RawChoice;
  /** Camera photos only. */
  quality?: RawChoice;
}

function probability(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(1, Math.max(0, value))
    : 0;
}

function unexpected(answers: unknown): AppError {
  return new AppError('CLASSIFY_FAILED', {
    message: `Unexpected model answer: ${JSON.stringify(answers)}`,
  });
}

const CONTENTS = Object.keys(CONTENT_QUESTION.content.criteria) as Content[];
const CAMERA_CONTENTS = subtypesOf('camera photo');

/**
 * Stage 1's answer as kind probabilities: a camera photo is as likely as all
 * its options together. Throws on an answer that isn't an option.
 */
function kindProbabilities(answers: RawStage1): Record<ImageKind, number> {
  const { content } = answers;
  if (!content || !CONTENTS.some(c => c === content.choice)) {
    throw unexpected(answers);
  }
  const p = (option: Content) => probability(content.probabilities?.[option]);
  return Object.fromEntries(
    KINDS.map(k => [
      k,
      k === 'camera photo'
        ? probability(CAMERA_CONTENTS.reduce((sum, c) => sum + p(c), 0))
        : p(k),
    ]),
  ) as Record<ImageKind, number>;
}

/** What is in a camera photo: stage 1's camera options, summing to 1. */
function cameraContent({ content }: RawStage1): RawChoice {
  const weights = CAMERA_CONTENTS.map(c =>
    // Floored: a file name can make it a camera photo against the model.
    Math.max(1e-6, probability(content?.probabilities?.[c])),
  );
  const total = weights.reduce((a, b) => a + b, 0);
  const top = weights.indexOf(Math.max(...weights));
  return {
    choice: CAMERA_CONTENTS[top],
    probabilities: Object.fromEntries(
      CAMERA_CONTENTS.map((c, i) => [c, weights[i]! / total]),
    ),
  };
}

export interface RawClassification {
  stage1: RawStage1;
  stage2: RawStage2;
  /** The kind picked after the nudge (stage 2 asked its details). */
  kind: ReturnType<typeof pickKind>;
  photo: Pick<PhotoContext, 'hints' | 'ageDays' | 'sizeBytes'>;
}

/** Exported for tests. Validates native output instead of trusting it. */
export function toClassification(
  raw: RawClassification,
  meta: Pick<
    Classification,
    'inputTokens' | 'durationMs' | 'backend' | 'imageSize'
  >,
): Classification {
  const { stage1, stage2, kind, photo } = raw;
  const modelProbabilities = kindProbabilities(stage1);
  const options: string[] = subtypesOf(kind.label);
  const isCamera = kind.label === 'camera photo';
  const subtype = isCamera ? cameraContent(stage1) : stage2.subtype;
  const label = options.find(s => s === subtype?.choice);
  const quality = isCamera ? qualityOf(stage2.quality) : null;
  if (!label || quality === undefined) {
    throw unexpected({ ...stage1, ...stage2 });
  }
  const probabilities = Object.fromEntries(
    options.map(s => [s, probability(subtype?.probabilities?.[s])]),
  ) as Partial<Record<Subtype, number>>;
  const clutter = scoreClutter({
    kind: kind.label,
    subtypeProbabilities: probabilities,
    qualityProbabilities: quality?.probabilities,
    hints: photo.hints,
    ageDays: photo.ageDays,
    sizeBytes: photo.sizeBytes,
  });
  return {
    kind: { ...kind, modelProbabilities },
    subtype: {
      label: label as Subtype,
      probability: probabilities[label as Subtype] ?? 0,
      probabilities,
    },
    quality,
    clutter,
    ...meta,
  };
}

/** A camera photo's quality answer; undefined when it isn't a valid one. */
function qualityOf(
  answer: RawChoice | undefined,
): Classification['quality'] | undefined {
  const label = PHOTO_QUALITIES.find(q => q === answer?.choice);
  if (!label) {
    return undefined;
  }
  const probabilities = Object.fromEntries(
    PHOTO_QUALITIES.map(q => [q, probability(answer?.probabilities?.[q])]),
  ) as Record<PhotoQuality, number>;
  return { label, probabilities };
}
