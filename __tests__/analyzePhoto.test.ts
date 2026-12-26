import { analyzePhoto, preparePhoto } from '@/features/classifier/analyzePhoto';
import { classifyImage } from '@/features/classifier/classifier';
import {
  deleteAnalysisFile,
  exportPhotoForAnalysis,
  type Photo,
} from '@/features/gallery/api/mediaLibrary';

jest.mock('@/features/classifier/classifier', () => ({
  classifyImage: jest.fn(async () => ({ ok: true })),
}));
jest.mock('@/features/gallery/api/mediaLibrary', () => ({
  exportPhotoForAnalysis: jest.fn(async (id: string) => `/cache/${id}.jpg`),
  deleteAnalysisFile: jest.fn(async () => undefined),
}));

const exportPhoto = exportPhotoForAnalysis as jest.Mock;
const deleteFile = deleteAnalysisFile as jest.Mock;
const classify = classifyImage as jest.Mock;
const PATHS = { model: '/m.gguf', mmproj: '/p.gguf' };

const photo = (id: string): Photo => ({
  id,
  uri: `content://media/${id}`,
  width: 10,
  height: 10,
  sizeBytes: 1,
  takenAt: 1,
  mimeType: 'image/jpeg',
  bucket: 'Camera',
  name: `${id}.jpg`,
});

const flush = () => new Promise<void>(resolve => setImmediate(() => resolve()));

beforeEach(() => jest.clearAllMocks());

describe('analyzePhoto', () => {
  it('uses a prepared export instead of exporting again', async () => {
    const prepared = preparePhoto(photo('1'));
    expect(exportPhoto).toHaveBeenCalledTimes(1);
    await analyzePhoto(photo('1'), PATHS, {
      prepared,
      backend: 'cpu',
    });
    expect(exportPhoto).toHaveBeenCalledTimes(1);
    expect(classify).toHaveBeenCalledWith(
      '/cache/1.jpg',
      expect.anything(),
      expect.objectContaining({ backend: 'cpu' }),
      undefined,
    );
    expect(deleteFile).toHaveBeenCalledWith('/cache/1.jpg');
  });

  it("discards another photo's export and exports this one", async () => {
    const prepared = preparePhoto(photo('2'));
    await analyzePhoto(photo('1'), PATHS, { prepared });
    await flush();
    expect(exportPhoto).toHaveBeenCalledTimes(2);
    expect(classify.mock.calls[0][0]).toBe('/cache/1.jpg');
    expect(deleteFile).toHaveBeenCalledWith('/cache/2.jpg');
    expect(deleteFile).toHaveBeenCalledWith('/cache/1.jpg');
  });

  it('fails like an export when the prepared export failed', async () => {
    exportPhoto.mockRejectedValueOnce(new Error('decode failed'));
    const prepared = preparePhoto(photo('1'));
    await expect(analyzePhoto(photo('1'), PATHS, { prepared })).rejects.toThrow(
      'decode failed',
    );
    expect(classify).not.toHaveBeenCalled();
    expect(deleteFile).not.toHaveBeenCalled();
  });
});
