import type * as ClassifierModule from '@/features/classifier/classifier';
import { IMAGE_SIZES } from '@/features/classifier/imageSizes';
import type { ModelPaths } from '@/features/classifier/modelManifest';
import type { PhotoContext } from '@/features/classifier/photoContext';

const PATHS: ModelPaths = {
  model: '/models/d1-omni-600M-Q8_0.gguf',
  mmproj: '/models/mmproj-d1-omni-600M-Q8_0.gguf',
};
const CPU = { paths: PATHS, backend: 'cpu', imageSize: 'small' } as const;
const GPU = { paths: PATHS, backend: 'gpu', imageSize: 'small' } as const;

const PHOTO: PhotoContext = {
  sizeBytes: 300_000,
  state: {
    file_name: 'IMG-20230101-WA0001.jpg',
    album: 'WhatsApp Images',
    taken: '2023-01-01',
    age: '2 years old',
  },
  hints: { screenshot: false, sharedFrom: 'WhatsApp', camera: false },
  ageDays: 800,
};

/** Model answers per stage, for a meme and for a photo of people. */
const MEME_CONTENT = {
  content: {
    type: 'choice',
    choice: 'graphic',
    confidence: 0.6,
    probabilities: { people: 0.2, graphic: 0.7, screenshot: 0.05 },
  },
};
/** `graphic` is its strongest single option, all camera ones together more. */
const PEOPLE_CONTENT = {
  content: {
    type: 'choice',
    choice: 'graphic',
    confidence: 0.1,
    probabilities: { people: 0.36, food: 0.2, graphic: 0.4, document: 0.04 },
  },
};
const GRAPHIC_SUBTYPE = {
  subtype: {
    type: 'choice',
    choice: 'meme',
    confidence: 0.6,
    probabilities: { meme: 0.8, 'social post': 0.1, quote: 0.1 },
  },
};
const CAMERA_QUALITY = {
  quality: {
    type: 'choice',
    choice: 'clear',
    confidence: 0.6,
    probabilities: { clear: 0.8, blurry: 0.1, dark: 0.05, accidental: 0.05 },
  },
};

type DecideArgs = { questions: Record<string, unknown>; state: unknown };

/** Answers like the model: by which question set was asked. */
function answer({ questions }: DecideArgs, content: object) {
  if ('content' in questions) {
    return content;
  }
  return 'quality' in questions ? CAMERA_QUALITY : GRAPHIC_SUBTYPE;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(r => (resolve = r));
  return { promise, resolve };
}

function fakeContext(
  decisionType = 'lfm2-d1-omni',
  gpu = false,
  content: object = MEME_CONTENT,
) {
  return {
    gpu,
    reasonNoGPU: gpu ? '' : 'no OpenCL',
    devices: [],
    model: { decision: { type: decisionType, imageInput: true } },
    initMultimodal: jest.fn(async () => true),
    decide: jest.fn(async (args: DecideArgs) => ({
      model: 'd1-omni-600M',
      answers: answer(args, content),
      usage: { input_tokens: 300, output_tokens: 0 },
    })),
    release: jest.fn(async () => undefined),
  };
}

/** Lets queued promise callbacks run. */
async function flush() {
  for (let i = 0; i < 10; i++) {
    await Promise.resolve();
  }
}

let classifier: typeof ClassifierModule;
let initLlama: jest.Mock;
let appStateListener: ((state: string) => void) | undefined;

beforeEach(() => {
  jest.useFakeTimers();
  // Fresh module state (loaded context, queue, timers) for every test.
  jest.resetModules();
  const { AppState } = require('react-native');
  appStateListener = undefined;
  AppState.addEventListener.mockImplementation(
    (_event: string, listener: (state: string) => void) => {
      appStateListener = listener;
      return { remove: jest.fn() };
    },
  );
  initLlama = require('llama.rn').initLlama;
  initLlama.mockReset();
  classifier = require('@/features/classifier/classifier');
});

afterEach(() => {
  jest.useRealTimers();
});

describe('classifier', () => {
  it('loads the model once for concurrent calls and maps the answers', async () => {
    const ctx = fakeContext();
    initLlama.mockResolvedValue(ctx);

    const [a, b] = await Promise.all([
      classifier.classifyImage('/cache/a.jpg', PHOTO, CPU),
      classifier.classifyImage('/cache/b.jpg', PHOTO, CPU),
    ]);

    expect(initLlama).toHaveBeenCalledTimes(1);
    expect(initLlama).toHaveBeenCalledWith(
      expect.objectContaining({ model: PATHS.model, n_gpu_layers: 0 }),
    );
    expect(ctx.initMultimodal).toHaveBeenCalledWith(
      expect.objectContaining({ path: PATHS.mmproj, use_gpu: false }),
    );
    // Two stages per photo, the image only (details go to the rules).
    expect(ctx.decide).toHaveBeenCalledTimes(4);
    expect(ctx.decide).toHaveBeenCalledWith(
      expect.objectContaining({ state: null, images: ['/cache/a.jpg'] }),
    );
    expect(a.kind.modelProbabilities.graphic).toBe(0.7);
    expect(a.kind.label).toBe('graphic');
    expect(a.subtype.label).toBe('meme');
    expect(a.subtype.probability).toBe(0.8);
    expect(a.quality).toBeNull();
    expect(a.clutter.probability).toBeGreaterThan(0.9);
    expect(a.clutter.reasons).toEqual(['Meme', '2 years old', 'From WhatsApp']);
    expect(a.inputTokens).toBe(600);
    expect(b.subtype.label).toBe('meme');
  });

  it('keeps an old WhatsApp photo of people, and takes what is in it from stage 1', async () => {
    const ctx = fakeContext(undefined, false, PEOPLE_CONTENT);
    initLlama.mockResolvedValue(ctx);
    const result = await classifier.classifyImage('/a.jpg', PHOTO, CPU);
    expect(result.kind.label).toBe('camera photo');
    expect(result.kind.modelProbabilities['camera photo']).toBeCloseTo(0.56);
    expect(result.subtype.label).toBe('people');
    expect(result.subtype.probability).toBeCloseTo(0.36 / 0.56);
    expect(result.quality?.label).toBe('clear');
    expect(result.clutter.isClutter).toBe(false);
    expect(ctx.decide).toHaveBeenCalledTimes(2);
  });

  it('still says what is in it when only the file name makes it a camera photo', () => {
    const result = classifier.toClassification(
      {
        stage1: {
          content: { choice: 'screenshot', probabilities: { screenshot: 1 } },
        },
        stage2: CAMERA_QUALITY,
        kind: {
          label: 'camera photo',
          probabilities: {
            'camera photo': 1,
            screenshot: 0,
            graphic: 0,
            document: 0,
          },
        },
        photo: PHOTO,
      },
      { inputTokens: 1, durationMs: 1, backend: 'cpu', imageSize: 'small' },
    );
    expect(result.subtype.probability).toBeCloseTo(0.2);
  });

  it('sizes the image token cap and batch by image size, and reloads when it changes', async () => {
    const small = fakeContext();
    const large = fakeContext();
    initLlama.mockResolvedValueOnce(small).mockResolvedValueOnce(large);

    await classifier.classifyImage('/a.jpg', PHOTO, CPU);
    expect(initLlama).toHaveBeenLastCalledWith(
      expect.objectContaining({ n_batch: 768, n_ubatch: 768 }),
    );
    expect(small.initMultimodal).toHaveBeenCalledWith(
      expect.objectContaining({ image_max_tokens: 256 }),
    );

    const result = await classifier.classifyImage('/b.jpg', PHOTO, {
      ...CPU,
      imageSize: 'large',
    });
    expect(small.release).toHaveBeenCalledTimes(1);
    expect(initLlama).toHaveBeenLastCalledWith(
      expect.objectContaining({ n_batch: 1408 }),
    );
    expect(large.initMultimodal).toHaveBeenCalledWith(
      expect.objectContaining({ image_max_tokens: 896 }),
    );
    expect(result.imageSize).toBe('large');
  });

  it('never makes an image large enough to be split into tiles', () => {
    // llama.cpp tiles an image above 2× its token budget (32×32 px a token).
    for (const { maxDimension, maxTokens } of Object.values(IMAGE_SIZES)) {
      expect(maxDimension * maxDimension).toBeLessThanOrEqual(
        2 * maxTokens * 32 * 32,
      );
    }
  });

  it('reports the loading phase only when the model is not loaded', async () => {
    initLlama.mockResolvedValue(fakeContext());
    const first: string[] = [];
    await classifier.classifyImage('/a.jpg', PHOTO, CPU, {
      onPhase: p => first.push(p),
    });
    const second: string[] = [];
    await classifier.classifyImage('/b.jpg', PHOTO, CPU, {
      onPhase: p => second.push(p),
    });
    expect(first).toEqual(['loading-model', 'analyzing']);
    expect(second).toEqual(['analyzing']);
  });

  it('runs one decision at a time', async () => {
    const ctx = fakeContext();
    const gate = deferred<void>();
    const original = ctx.decide.getMockImplementation()!;
    ctx.decide.mockImplementationOnce(async (args: DecideArgs) => {
      await gate.promise;
      return original(args);
    });
    initLlama.mockResolvedValue(ctx);

    const first = classifier.classifyImage('/a.jpg', PHOTO, CPU);
    const second = classifier.classifyImage('/b.jpg', PHOTO, CPU);
    await flush();
    expect(ctx.decide).toHaveBeenCalledTimes(1);

    gate.resolve();
    await Promise.all([first, second]);
    expect(ctx.decide).toHaveBeenCalledTimes(4); // two stages each
  });

  it('frees the model after being idle, not before', async () => {
    const ctx = fakeContext();
    initLlama.mockResolvedValue(ctx);
    await classifier.classifyImage('/a.jpg', PHOTO, CPU);
    await flush();

    jest.advanceTimersByTime(classifier.IDLE_RELEASE_MS - 1);
    await flush();
    expect(ctx.release).not.toHaveBeenCalled();

    jest.advanceTimersByTime(1);
    await flush();
    expect(ctx.release).toHaveBeenCalledTimes(1);

    // The next run loads it again.
    await classifier.classifyImage('/b.jpg', PHOTO, CPU);
    expect(initLlama).toHaveBeenCalledTimes(2);
  });

  it('a new run postpones the idle release', async () => {
    const ctx = fakeContext();
    initLlama.mockResolvedValue(ctx);
    await classifier.classifyImage('/a.jpg', PHOTO, CPU);
    await flush();
    jest.advanceTimersByTime(classifier.IDLE_RELEASE_MS - 1000);
    await classifier.classifyImage('/b.jpg', PHOTO, CPU);
    await flush();
    jest.advanceTimersByTime(2000);
    await flush();
    expect(ctx.release).not.toHaveBeenCalled();
  });

  it('frees the model when the app goes to the background, after the running decision', async () => {
    const ctx = fakeContext();
    const gate = deferred<void>();
    const original = ctx.decide.getMockImplementation()!;
    ctx.decide.mockImplementationOnce(async (args: DecideArgs) => {
      await gate.promise;
      return original(args);
    });
    initLlama.mockResolvedValue(ctx);

    const run = classifier.classifyImage('/a.jpg', PHOTO, CPU);
    await flush();
    expect(appStateListener).toBeDefined();
    appStateListener!('background');
    await flush();
    expect(ctx.release).not.toHaveBeenCalled(); // still deciding

    gate.resolve();
    await expect(run).resolves.toBeDefined();
    await flush();
    expect(ctx.release).toHaveBeenCalledTimes(1);
  });

  it('rejects a model that is not an image decision model, and frees it', async () => {
    const ctx = fakeContext('lfm2-d1'); // text-only decision model
    initLlama.mockResolvedValue(ctx);
    await expect(
      classifier.classifyImage('/a.jpg', PHOTO, CPU),
    ).rejects.toMatchObject({ code: 'MODEL_UNAVAILABLE' });
    expect(ctx.release).toHaveBeenCalledTimes(1);
    expect(ctx.decide).not.toHaveBeenCalled();
  });

  it('maps load and decide failures to app errors', async () => {
    initLlama.mockRejectedValueOnce(new Error('bad gguf'));
    await expect(
      classifier.classifyImage('/a.jpg', PHOTO, CPU),
    ).rejects.toMatchObject({ code: 'MODEL_UNAVAILABLE' });

    const ctx = fakeContext();
    ctx.decide.mockRejectedValueOnce(new Error('does not fit in one batch'));
    initLlama.mockResolvedValue(ctx);
    await expect(
      classifier.classifyImage('/a.jpg', PHOTO, CPU),
    ).rejects.toMatchObject({ code: 'CLASSIFY_FAILED' });
    // The queue keeps working after a failure.
    await expect(
      classifier.classifyImage('/b.jpg', PHOTO, CPU),
    ).resolves.toBeDefined();
  });

  describe('GPU', () => {
    // The same (fresh, after resetModules) storage instance the classifier uses.
    let storage: typeof import('@/lib/storage').storage;
    beforeEach(() => {
      storage = require('@/lib/storage').storage;
      storage.remove('classifier.gpuInFlight');
    });

    it('runs on the GPU when it loads there', async () => {
      const ctx = fakeContext(undefined, true);
      initLlama.mockResolvedValue(ctx);
      const result = await classifier.classifyImage('/a.jpg', PHOTO, GPU);
      expect(initLlama).toHaveBeenCalledWith(
        expect.objectContaining({ n_gpu_layers: 99 }),
      );
      expect(ctx.initMultimodal).toHaveBeenCalledWith(
        expect.objectContaining({ use_gpu: true }),
      );
      expect(result.backend).toBe('gpu');
      expect(storage.getString('classifier.gpuInFlight')).toBeUndefined();
    });

    it('falls back to the CPU when the GPU load fails', async () => {
      const cpu = fakeContext();
      initLlama
        .mockRejectedValueOnce(new Error('OpenCL init failed'))
        .mockResolvedValueOnce(cpu);
      const result = await classifier.classifyImage('/a.jpg', PHOTO, GPU);
      expect(initLlama).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({ n_gpu_layers: 0 }),
      );
      expect(result.backend).toBe('cpu');
      expect(storage.getString('classifier.gpuInFlight')).toBeUndefined();
    });

    it('does not retry on the CPU for a model it cannot use', async () => {
      initLlama.mockResolvedValue(fakeContext('lfm2-d1', true));
      await expect(
        classifier.classifyImage('/a.jpg', PHOTO, GPU),
      ).rejects.toMatchObject({ code: 'MODEL_UNAVAILABLE' });
      expect(initLlama).toHaveBeenCalledTimes(1);
    });

    it('stays on the CPU after a native crash during GPU work', async () => {
      // What a process killed mid-GPU-run leaves behind.
      storage.set('classifier.gpuInFlight', '123');
      initLlama.mockResolvedValue(fakeContext());
      const result = await classifier.classifyImage('/a.jpg', PHOTO, GPU);
      expect(initLlama).toHaveBeenCalledWith(
        expect.objectContaining({ n_gpu_layers: 0 }),
      );
      expect(result.backend).toBe('cpu');

      classifier.resetGpuCrashGuard();
      await classifier.releaseClassifier();
      initLlama.mockResolvedValue(fakeContext(undefined, true));
      await expect(
        classifier.classifyImage('/b.jpg', PHOTO, GPU),
      ).resolves.toMatchObject({ backend: 'gpu' });
    });

    it('reloads when the backend changes', async () => {
      initLlama.mockResolvedValue(fakeContext());
      await classifier.classifyImage('/a.jpg', PHOTO, CPU);
      initLlama.mockResolvedValue(fakeContext(undefined, true));
      await classifier.classifyImage('/b.jpg', PHOTO, GPU);
      expect(initLlama).toHaveBeenCalledTimes(2);
    });
  });

  it('validates the native answer', () => {
    const meta = {
      inputTokens: 1,
      durationMs: 1,
      backend: 'cpu',
      imageSize: 'small',
    } as const;
    const kind = {
      label: 'screenshot',
      probabilities: {
        'camera photo': 0,
        screenshot: 1,
        graphic: 0,
        document: 0,
      },
    } as const;
    const stage1 = {
      content: { choice: 'screenshot', probabilities: { screenshot: 1 } },
    };
    // A subtype that is not an option of the picked kind.
    expect(() =>
      classifier.toClassification(
        {
          stage1,
          stage2: { subtype: { choice: 'people' } },
          kind,
          photo: PHOTO,
        },
        meta,
      ),
    ).toThrow();
    expect(() =>
      classifier.toClassification(
        {
          stage1: { content: { choice: 'selfie' } },
          stage2: { subtype: { choice: 'map' } },
          kind,
          photo: PHOTO,
        },
        meta,
      ),
    ).toThrow();
    // A camera photo needs its quality answer.
    expect(() =>
      classifier.toClassification(
        {
          stage1,
          stage2: { subtype: { choice: 'people' } },
          kind: { ...kind, label: 'camera photo' },
          photo: PHOTO,
        },
        meta,
      ),
    ).toThrow();
    const result = classifier.toClassification(
      {
        stage1: {
          content: { choice: 'screenshot', probabilities: { screenshot: 1.4 } },
        },
        stage2: { subtype: { choice: 'map', probabilities: { map: 1.4 } } },
        kind,
        photo: PHOTO,
      },
      meta,
    );
    expect(result.backend).toBe('cpu');
    expect(result.kind.modelProbabilities).toEqual({
      'camera photo': 0,
      screenshot: 1,
      graphic: 0,
      document: 0,
    });
    expect(result.subtype.probability).toBe(1);
    expect(result.subtype.probabilities.chat).toBe(0);
    expect(result.quality).toBeNull();
    expect(Number.isFinite(result.clutter.probability)).toBe(true);
  });
});
