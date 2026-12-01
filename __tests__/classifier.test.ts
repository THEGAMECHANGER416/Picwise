import type * as ClassifierModule from '@/features/classifier/classifier';
import type { ModelPaths } from '@/features/classifier/modelManifest';

const PATHS: ModelPaths = {
  model: '/models/d1-omni-600M-Q8_0.gguf',
  mmproj: '/models/mmproj-d1-omni-600M-Q8_0.gguf',
};
const CPU = { paths: PATHS, backend: 'cpu' } as const;
const GPU = { paths: PATHS, backend: 'gpu' } as const;

const ANSWERS = {
  category: {
    type: 'choice',
    choice: 'screenshot',
    confidence: 0.8,
    probabilities: { screenshot: 0.9, 'camera roll': 0.06, document: 0.04 },
  },
  is_clutter: { type: 'noul', noul: 0.73 },
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(r => (resolve = r));
  return { promise, resolve };
}

function fakeContext(decisionType = 'lfm2-d1-omni', gpu = false) {
  return {
    gpu,
    reasonNoGPU: gpu ? '' : 'no OpenCL',
    devices: [],
    model: { decision: { type: decisionType, imageInput: true } },
    initMultimodal: jest.fn(async () => true),
    decide: jest.fn(async () => ({
      model: 'd1-omni-600M',
      answers: ANSWERS,
      usage: { input_tokens: 420, output_tokens: 0 },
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
      classifier.classifyImage('/cache/a.jpg', CPU),
      classifier.classifyImage('/cache/b.jpg', CPU),
    ]);

    expect(initLlama).toHaveBeenCalledTimes(1);
    expect(initLlama).toHaveBeenCalledWith(
      expect.objectContaining({ model: PATHS.model, n_gpu_layers: 0 }),
    );
    expect(ctx.initMultimodal).toHaveBeenCalledWith(
      expect.objectContaining({ path: PATHS.mmproj, use_gpu: false }),
    );
    expect(ctx.decide).toHaveBeenCalledWith(
      expect.objectContaining({ state: null, images: ['/cache/a.jpg'] }),
    );
    expect(a.category.label).toBe('screenshot');
    expect(a.category.probabilities.screenshot).toBe(0.9);
    expect(a.clutterProbability).toBe(0.73);
    expect(a.inputTokens).toBe(420);
    expect(b.category.label).toBe('screenshot');
  });

  it('reports the loading phase only when the model is not loaded', async () => {
    initLlama.mockResolvedValue(fakeContext());
    const first: string[] = [];
    await classifier.classifyImage('/a.jpg', CPU, p => first.push(p));
    const second: string[] = [];
    await classifier.classifyImage('/b.jpg', CPU, p => second.push(p));
    expect(first).toEqual(['loading-model', 'analyzing']);
    expect(second).toEqual(['analyzing']);
  });

  it('runs one decision at a time', async () => {
    const ctx = fakeContext();
    const gate = deferred<void>();
    const original = ctx.decide.getMockImplementation()!;
    ctx.decide.mockImplementationOnce(async () => {
      await gate.promise;
      return original();
    });
    initLlama.mockResolvedValue(ctx);

    const first = classifier.classifyImage('/a.jpg', CPU);
    const second = classifier.classifyImage('/b.jpg', CPU);
    await flush();
    expect(ctx.decide).toHaveBeenCalledTimes(1);

    gate.resolve();
    await Promise.all([first, second]);
    expect(ctx.decide).toHaveBeenCalledTimes(2);
  });

  it('frees the model after being idle, not before', async () => {
    const ctx = fakeContext();
    initLlama.mockResolvedValue(ctx);
    await classifier.classifyImage('/a.jpg', CPU);
    await flush();

    jest.advanceTimersByTime(classifier.IDLE_RELEASE_MS - 1);
    await flush();
    expect(ctx.release).not.toHaveBeenCalled();

    jest.advanceTimersByTime(1);
    await flush();
    expect(ctx.release).toHaveBeenCalledTimes(1);

    // The next run loads it again.
    await classifier.classifyImage('/b.jpg', CPU);
    expect(initLlama).toHaveBeenCalledTimes(2);
  });

  it('a new run postpones the idle release', async () => {
    const ctx = fakeContext();
    initLlama.mockResolvedValue(ctx);
    await classifier.classifyImage('/a.jpg', CPU);
    await flush();
    jest.advanceTimersByTime(classifier.IDLE_RELEASE_MS - 1000);
    await classifier.classifyImage('/b.jpg', CPU);
    await flush();
    jest.advanceTimersByTime(2000);
    await flush();
    expect(ctx.release).not.toHaveBeenCalled();
  });

  it('frees the model when the app goes to the background, after the running decision', async () => {
    const ctx = fakeContext();
    const gate = deferred<void>();
    const original = ctx.decide.getMockImplementation()!;
    ctx.decide.mockImplementationOnce(async () => {
      await gate.promise;
      return original();
    });
    initLlama.mockResolvedValue(ctx);

    const run = classifier.classifyImage('/a.jpg', CPU);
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
    await expect(classifier.classifyImage('/a.jpg', CPU)).rejects.toMatchObject(
      { code: 'MODEL_UNAVAILABLE' },
    );
    expect(ctx.release).toHaveBeenCalledTimes(1);
    expect(ctx.decide).not.toHaveBeenCalled();
  });

  it('maps load and decide failures to app errors', async () => {
    initLlama.mockRejectedValueOnce(new Error('bad gguf'));
    await expect(classifier.classifyImage('/a.jpg', CPU)).rejects.toMatchObject(
      { code: 'MODEL_UNAVAILABLE' },
    );

    const ctx = fakeContext();
    ctx.decide.mockRejectedValueOnce(new Error('does not fit in one batch'));
    initLlama.mockResolvedValue(ctx);
    await expect(classifier.classifyImage('/a.jpg', CPU)).rejects.toMatchObject(
      { code: 'CLASSIFY_FAILED' },
    );
    // The queue keeps working after a failure.
    await expect(
      classifier.classifyImage('/b.jpg', CPU),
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
      const result = await classifier.classifyImage('/a.jpg', GPU);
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
      const result = await classifier.classifyImage('/a.jpg', GPU);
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
        classifier.classifyImage('/a.jpg', GPU),
      ).rejects.toMatchObject({ code: 'MODEL_UNAVAILABLE' });
      expect(initLlama).toHaveBeenCalledTimes(1);
    });

    it('stays on the CPU after a native crash during GPU work', async () => {
      // What a process killed mid-GPU-run leaves behind.
      storage.set('classifier.gpuInFlight', '123');
      initLlama.mockResolvedValue(fakeContext());
      const result = await classifier.classifyImage('/a.jpg', GPU);
      expect(initLlama).toHaveBeenCalledWith(
        expect.objectContaining({ n_gpu_layers: 0 }),
      );
      expect(result.backend).toBe('cpu');

      classifier.resetGpuCrashGuard();
      await classifier.releaseClassifier();
      initLlama.mockResolvedValue(fakeContext(undefined, true));
      await expect(
        classifier.classifyImage('/b.jpg', GPU),
      ).resolves.toMatchObject({ backend: 'gpu' });
    });

    it('reloads when the backend changes', async () => {
      initLlama.mockResolvedValue(fakeContext());
      await classifier.classifyImage('/a.jpg', CPU);
      initLlama.mockResolvedValue(fakeContext(undefined, true));
      await classifier.classifyImage('/b.jpg', GPU);
      expect(initLlama).toHaveBeenCalledTimes(2);
    });
  });

  it('validates the native answer', () => {
    const meta = { inputTokens: 1, durationMs: 1, backend: 'cpu' } as const;
    expect(() =>
      classifier.toClassification(
        { category: { choice: 'selfie' }, is_clutter: { noul: 0.1 } },
        meta,
      ),
    ).toThrow();
    const result = classifier.toClassification(
      {
        category: { choice: 'document', probabilities: { document: 1.4 } },
        is_clutter: { noul: Number.NaN },
      },
      meta,
    );
    expect(result.backend).toBe('cpu');
    expect(result.category.probabilities).toEqual({
      screenshot: 0,
      'camera roll': 0,
      document: 1,
    });
    expect(result.clutterProbability).toBe(0);
  });
});
