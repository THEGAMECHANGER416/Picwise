import { MAX_REMOVE } from '@/features/gallery/api/mediaLibrary';
import { useGalleryStore } from '@/features/gallery/galleryStore';
import {
  removedMessage,
  removeWithConfirmation,
} from '@/features/gallery/removePhotosFlow';
import { forgetPhotos } from '@/features/scan/forgetPhotos';
import NativeMediaLibrary from '@/native/specs/NativeMediaLibrary';

// The error toast's timer would outlive the test.
jest.mock('@/components', () => ({ toast: { show: jest.fn() } }));
jest.mock('@/features/scan/forgetPhotos', () => ({ forgetPhotos: jest.fn() }));

const media = NativeMediaLibrary as jest.Mocked<typeof NativeMediaLibrary>;
const photos = [
  { id: '1', sizeBytes: 1000 },
  { id: '2', sizeBytes: 2000 },
];

describe('removeWithConfirmation', () => {
  let removeLocally: jest.SpyInstance;
  beforeEach(() => {
    removeLocally = jest.spyOn(useGalleryStore.getState(), 'removeLocally');
    media.trashPhotos.mockReset();
    jest.mocked(forgetPhotos).mockClear();
  });
  afterEach(() => jest.restoreAllMocks());

  it('asks Android once for all photos, then removes them locally', async () => {
    media.trashPhotos.mockResolvedValue(true);
    await expect(
      removeWithConfirmation(photos, 'trash'),
    ).resolves.toMatchObject({ outcome: 'removed' });
    expect(media.trashPhotos).toHaveBeenCalledTimes(1);
    expect(media.trashPhotos).toHaveBeenCalledWith(['1', '2']);
    expect(removeLocally).toHaveBeenCalledWith(new Set(['1', '2']));
    // Nothing of them may come back as a deck card or stay in Review.
    expect(forgetPhotos).toHaveBeenCalledWith(new Set(['1', '2']));
  });

  it('changes nothing when the user cancels the system dialog', async () => {
    media.trashPhotos.mockResolvedValue(false);
    await expect(
      removeWithConfirmation(photos, 'trash'),
    ).resolves.toMatchObject({ outcome: 'cancelled' });
    expect(removeLocally).not.toHaveBeenCalled();
    expect(forgetPhotos).not.toHaveBeenCalled();
  });

  it('treats an already-open dialog as a cancel, other errors as failures', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    media.trashPhotos.mockRejectedValueOnce(
      Object.assign(new Error('busy'), { code: 'E_BUSY' }),
    );
    await expect(
      removeWithConfirmation(photos, 'trash'),
    ).resolves.toMatchObject({ outcome: 'cancelled' });
    media.trashPhotos.mockRejectedValueOnce(
      Object.assign(new Error('nope'), { code: 'E_DELETE' }),
    );
    await expect(
      removeWithConfirmation(photos, 'trash'),
    ).resolves.toMatchObject({ outcome: 'failed' });
    expect(removeLocally).not.toHaveBeenCalled();
  });

  it('runs one request at a time', async () => {
    let answer: (value: boolean) => void = () => undefined;
    media.trashPhotos.mockImplementationOnce(
      () => new Promise(resolve => (answer = resolve)),
    );
    const first = removeWithConfirmation(photos, 'trash');
    await expect(
      removeWithConfirmation(photos, 'trash'),
    ).resolves.toMatchObject({ outcome: 'cancelled' });
    answer(true);
    await expect(first).resolves.toMatchObject({ outcome: 'removed' });
    expect(media.trashPhotos).toHaveBeenCalledTimes(1);
  });

  it('splits more than Android takes at once, and counts what was confirmed', async () => {
    const many = Array.from({ length: MAX_REMOVE * 2 + 1 }, (_, i) => ({
      id: String(i),
      sizeBytes: 10,
    }));
    media.trashPhotos.mockResolvedValue(true);
    await expect(removeWithConfirmation(many, 'trash')).resolves.toEqual({
      outcome: 'removed',
      count: many.length,
      bytes: many.length * 10,
    });
    expect(media.trashPhotos.mock.calls.map(([ids]) => ids.length)).toEqual([
      MAX_REMOVE,
      MAX_REMOVE,
      1,
    ]);

    // Cancelled in the second dialog: only the first part is gone.
    removeLocally.mockClear();
    media.trashPhotos.mockReset();
    media.trashPhotos.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    await expect(removeWithConfirmation(many, 'trash')).resolves.toEqual({
      outcome: 'removed',
      count: MAX_REMOVE,
      bytes: MAX_REMOVE * 10,
    });
    expect(media.trashPhotos).toHaveBeenCalledTimes(2);
    expect(removeLocally).toHaveBeenCalledTimes(1);
  });

  it('describes the result', () => {
    expect(removedMessage(2, 3000, 'trash')).toBe('2 photos moved to trash');
    expect(removedMessage(1, 3000, 'permanent')).toBe(
      '1 photo deleted · 3.0 KB freed',
    );
  });
});
