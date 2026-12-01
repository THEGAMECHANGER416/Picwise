import * as classifier from '@/features/classifier/classifier';
import {
  MAX_CACHED_RESULTS,
  useClassificationStore,
} from '@/features/classifier/useClassification';
import { AppError } from '@/lib/errors';
import NativeMediaLibrary from '@/native/specs/NativeMediaLibrary';

jest.mock('@/features/classifier/classifier', () => ({
  classifyImage: jest.fn(),
}));

const classifyImage = classifier.classifyImage as jest.Mock;
const exportPhoto = NativeMediaLibrary.exportPhotoForAnalysis as jest.Mock;
const deleteFile = NativeMediaLibrary.deleteAnalysisFile as jest.Mock;

const PATHS = { model: '/m.gguf', mmproj: '/p.gguf' };
const RESULT: classifier.Classification = {
  category: {
    label: 'document',
    confidence: 0.9,
    probabilities: { screenshot: 0.02, 'camera roll': 0.03, document: 0.95 },
  },
  clutterProbability: 0.2,
  inputTokens: 300,
  durationMs: 1200,
  backend: 'cpu',
};

const entry = (id: string) => useClassificationStore.getState().entries.get(id);

beforeEach(() => {
  useClassificationStore.setState({ entries: new Map() });
  classifyImage.mockReset();
  exportPhoto.mockClear();
  deleteFile.mockClear();
});

describe('classification store', () => {
  it('exports, classifies, stores the result and deletes the temp file', async () => {
    const phases: string[] = [];
    classifyImage.mockImplementation(async (_file, _paths, onPhase) => {
      onPhase('analyzing');
      phases.push(entry('7')!.phase);
      return RESULT;
    });

    await useClassificationStore.getState().classify('7', PATHS);

    expect(exportPhoto).toHaveBeenCalledWith('7', 1024);
    expect(classifyImage).toHaveBeenCalledWith(
      '/data/cache/analysis/photo-7.jpg',
      { paths: PATHS, backend: 'gpu' },
      expect.any(Function),
    );
    expect(phases).toEqual(['analyzing']);
    expect(entry('7')).toEqual({ phase: 'done', result: RESULT });
    expect(deleteFile).toHaveBeenCalledWith('/data/cache/analysis/photo-7.jpg');
  });

  it('records the error and still deletes the temp file', async () => {
    classifyImage.mockRejectedValue(new AppError('MODEL_UNAVAILABLE'));
    await useClassificationStore.getState().classify('7', PATHS);
    const failed = entry('7');
    expect(failed?.phase).toBe('error');
    expect(failed?.phase === 'error' && failed.error.code).toBe(
      'MODEL_UNAVAILABLE',
    );
    expect(deleteFile).toHaveBeenCalledTimes(1);
  });

  it('maps an export failure to CLASSIFY_FAILED', async () => {
    exportPhoto.mockRejectedValueOnce(
      Object.assign(new Error('decode failed'), { code: 'E_EXPORT' }),
    );
    await useClassificationStore.getState().classify('7', PATHS);
    const failed = entry('7');
    expect(failed?.phase === 'error' && failed.error.code).toBe(
      'CLASSIFY_FAILED',
    );
    expect(classifyImage).not.toHaveBeenCalled();
    expect(deleteFile).not.toHaveBeenCalled();
  });

  it('ignores a second request while the photo is being classified', async () => {
    let finish!: (value: classifier.Classification) => void;
    classifyImage.mockReturnValue(new Promise(r => (finish = r)));
    const first = useClassificationStore.getState().classify('7', PATHS);
    await useClassificationStore.getState().classify('7', PATHS);
    finish(RESULT);
    await first;
    expect(exportPhoto).toHaveBeenCalledTimes(1);
  });

  it('keeps at most MAX_CACHED_RESULTS, evicting the oldest', async () => {
    classifyImage.mockResolvedValue(RESULT);
    // Numeric ids: an object would enumerate these out of insertion order.
    const ids = Array.from({ length: MAX_CACHED_RESULTS + 2 }, (_, i) =>
      String(1000 - i),
    );
    for (const id of ids) {
      await useClassificationStore.getState().classify(id, PATHS);
    }
    const kept = [...useClassificationStore.getState().entries.keys()];
    expect(kept).toHaveLength(MAX_CACHED_RESULTS);
    expect(kept).not.toContain(ids[0]);
    expect(kept).not.toContain(ids[1]);
    expect(kept).toContain(ids[ids.length - 1]);
  });
});
