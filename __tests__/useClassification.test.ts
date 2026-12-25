import * as classifier from '@/features/classifier/classifier';
import {
  MAX_CACHED_RESULTS,
  useClassificationStore,
} from '@/features/classifier/useClassification';
import type { Photo } from '@/features/gallery/api/mediaLibrary';
import { AppError } from '@/lib/errors';
import NativeMediaLibrary from '@/native/specs/NativeMediaLibrary';

jest.mock('@/features/classifier/classifier', () => ({
  classifyImage: jest.fn(),
}));

const classifyImage = classifier.classifyImage as jest.Mock;
const exportPhoto = NativeMediaLibrary.exportPhotoForAnalysis as jest.Mock;
const deleteFile = NativeMediaLibrary.deleteAnalysisFile as jest.Mock;

const PATHS = { model: '/m.gguf', mmproj: '/p.gguf' };
const photo = (id: string): Photo => ({
  id,
  uri: `content://media/external/images/media/${id}`,
  width: 1080,
  height: 2400,
  sizeBytes: 300_000,
  takenAt: new Date(2024, 0, 15).getTime(),
  mimeType: 'image/png',
  bucket: 'Screenshots',
  name: 'Screenshot_20240115-101500.png',
});

const RESULT: classifier.Classification = {
  kind: {
    label: 'screenshot',
    probabilities: {
      'camera photo': 0.01,
      screenshot: 0.97,
      graphic: 0.01,
      document: 0.01,
    },
    modelProbabilities: {
      'camera photo': 0.1,
      screenshot: 0.9,
      graphic: 0,
      document: 0,
    },
  },
  subtype: {
    label: 'website',
    probability: 0.7,
    probabilities: { website: 0.7 },
  },
  quality: null,
  clutter: {
    probability: 0.8,
    isClutter: 0.8 >= 0.5,
    reasons: ['Website screenshot'],
  },
  inputTokens: 300,
  durationMs: 1200,
  backend: 'cpu',
  imageSize: 'small',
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
    classifyImage.mockImplementation(async (_file, _photo, _paths, hooks) => {
      hooks.onPhase('analyzing');
      phases.push(entry('7')!.phase);
      return RESULT;
    });

    await useClassificationStore.getState().classify(photo('7'), PATHS);

    expect(exportPhoto).toHaveBeenCalledWith('7', 512); // 'small' by default
    expect(classifyImage).toHaveBeenCalledWith(
      '/data/cache/analysis/photo-7.jpg',
      expect.objectContaining({
        state: expect.objectContaining({
          file_name: 'Screenshot_20240115-101500.png',
          album: 'Screenshots',
          taken: '2024-01-15',
        }),
        hints: expect.objectContaining({ screenshot: true }),
      }),
      { paths: PATHS, backend: 'cpu', imageSize: 'small' },
      { onPhase: expect.any(Function) },
    );
    expect(phases).toEqual(['analyzing']);
    expect(entry('7')).toEqual({ phase: 'done', result: RESULT });
    expect(deleteFile).toHaveBeenCalledWith('/data/cache/analysis/photo-7.jpg');
  });

  it('records the error and still deletes the temp file', async () => {
    classifyImage.mockRejectedValue(new AppError('MODEL_UNAVAILABLE'));
    await useClassificationStore.getState().classify(photo('7'), PATHS);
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
    await useClassificationStore.getState().classify(photo('7'), PATHS);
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
    const first = useClassificationStore.getState().classify(photo('7'), PATHS);
    await useClassificationStore.getState().classify(photo('7'), PATHS);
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
      await useClassificationStore.getState().classify(photo(id), PATHS);
    }
    const kept = [...useClassificationStore.getState().entries.keys()];
    expect(kept).toHaveLength(MAX_CACHED_RESULTS);
    expect(kept).not.toContain(ids[0]);
    expect(kept).not.toContain(ids[1]);
    expect(kept).toContain(ids[ids.length - 1]);
  });
});
