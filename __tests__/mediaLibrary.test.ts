import {
  fetchLibraryStats,
  fetchPhotos,
} from '@/features/gallery/api/mediaLibrary';
import NativeMediaLibrary from '@/native/specs/NativeMediaLibrary';

const native = NativeMediaLibrary as jest.Mocked<typeof NativeMediaLibrary>;

describe('mediaLibrary', () => {
  it('maps E_PERMISSION to PERMISSION_DENIED', async () => {
    native.getPhotos.mockRejectedValueOnce(
      Object.assign(new Error('no access'), { code: 'E_PERMISSION' }),
    );
    await expect(fetchPhotos(60, null)).rejects.toMatchObject({
      code: 'PERMISSION_DENIED',
    });
  });

  it('maps any other native failure to MEDIA_QUERY_FAILED', async () => {
    native.getLibraryStats.mockRejectedValueOnce(
      Object.assign(new Error('boom'), { code: 'E_QUERY' }),
    );
    await expect(fetchLibraryStats()).rejects.toMatchObject({
      code: 'MEDIA_QUERY_FAILED',
      message: 'boom',
    });
  });

  it('passes pages through untouched', async () => {
    const page = await fetchPhotos(60, null);
    expect(page.items[0]?.bucket).toBe('Camera');
  });
});

describe('removePhotos', () => {
  const { removePhotos } = jest.requireActual<
    typeof import('@/features/gallery/api/mediaLibrary')
  >('@/features/gallery/api/mediaLibrary');

  it('routes to trash or permanent delete', async () => {
    await removePhotos(['1'], 'trash');
    expect(native.trashPhotos).toHaveBeenCalledWith(['1']);
    await removePhotos(['2'], 'permanent');
    expect(native.deletePhotos).toHaveBeenCalledWith(['2']);
  });

  it('does nothing for an empty selection', async () => {
    native.trashPhotos.mockClear();
    await expect(removePhotos([], 'trash')).resolves.toBe(false);
    expect(native.trashPhotos).not.toHaveBeenCalled();
  });

  it('maps native failures to DELETE_FAILED', async () => {
    native.deletePhotos.mockRejectedValueOnce(
      Object.assign(new Error('nope'), { code: 'E_DELETE' }),
    );
    await expect(removePhotos(['1'], 'permanent')).rejects.toMatchObject({
      code: 'DELETE_FAILED',
    });
  });

  it('reports an already-open confirmation as BUSY (not a failure)', async () => {
    native.trashPhotos.mockRejectedValueOnce(
      Object.assign(new Error('busy'), { code: 'E_BUSY' }),
    );
    await expect(removePhotos(['1'], 'trash')).rejects.toMatchObject({
      code: 'BUSY',
    });
  });
});
