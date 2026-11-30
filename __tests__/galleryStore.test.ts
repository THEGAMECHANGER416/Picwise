import type { Photo, PhotoPage } from '@/features/gallery/api/mediaLibrary';
import { initialGalleryState } from '@/features/gallery/galleryReducer';
import { PAGE_SIZE, useGalleryStore } from '@/features/gallery/galleryStore';
import NativeMediaLibrary from '@/native/specs/NativeMediaLibrary';

const native = NativeMediaLibrary as jest.Mocked<typeof NativeMediaLibrary>;

const photo = (id: number): Photo => ({
  id: String(id),
  uri: `content://media/${id}`,
  width: 100,
  height: 100,
  sizeBytes: 10,
  takenAt: 0,
  mimeType: 'image/jpeg',
  bucket: 'Camera',
  name: `IMG_${id}.jpg`,
});

/** A fake library of `size` photos served with the native keyset contract. */
function serveLibrary(size: number) {
  native.getPhotos.mockImplementation(async (limit, cursor) => {
    const start = cursor === null ? 0 : Number(cursor);
    const end = Math.min(size, start + Math.min(limit, 500));
    const items = Array.from({ length: end - start }, (_, i) =>
      photo(start + i),
    );
    return { items, nextCursor: end < size ? String(end) : null };
  });
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(r => {
    resolve = r;
  });
  return { promise, resolve };
}

beforeEach(() => {
  useGalleryStore.getState().reset();
  useGalleryStore.setState(initialGalleryState);
  native.getPhotos.mockReset();
  native.getLibraryStats.mockResolvedValue({ count: 0, totalBytes: 0 });
});

describe('galleryStore', () => {
  it('a background reload keeps everything already loaded (beyond one native page)', async () => {
    serveLibrary(2000);
    const store = useGalleryStore.getState();
    await store.load('initial');
    // Scroll far: 1,200 photos loaded.
    while (useGalleryStore.getState().photos.length < 1200) {
      await useGalleryStore.getState().loadMore();
    }
    const loaded = useGalleryStore.getState().photos.length;

    await useGalleryStore.getState().load('silent');
    expect(useGalleryStore.getState().photos.length).toBeGreaterThanOrEqual(
      loaded,
    );
  });

  it('does not paginate from a stale cursor while a reload is in flight', async () => {
    serveLibrary(300);
    await useGalleryStore.getState().load('initial');
    expect(useGalleryStore.getState().photos).toHaveLength(PAGE_SIZE);

    const pending = deferred<PhotoPage>();
    native.getPhotos.mockImplementationOnce(() => pending.promise);
    const reload = useGalleryStore.getState().load('silent');
    await useGalleryStore.getState().loadMore(); // must be a no-op
    pending.resolve({
      items: Array.from({ length: PAGE_SIZE }, (_, i) => photo(i)),
      nextCursor: String(PAGE_SIZE),
    });
    await reload;

    const ids = useGalleryStore.getState().photos.map(p => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toHaveLength(PAGE_SIZE);
  });

  it('drops a superseded response and clears flags on cancel', async () => {
    const pending = deferred<PhotoPage>();
    native.getPhotos.mockImplementationOnce(() => pending.promise);
    const load = useGalleryStore.getState().load('refresh');
    expect(useGalleryStore.getState().refreshing).toBe(true);

    useGalleryStore.getState().cancelPending();
    expect(useGalleryStore.getState().refreshing).toBe(false);

    pending.resolve({ items: [photo(1)], nextCursor: null });
    await expect(load).resolves.toBeNull();
    expect(useGalleryStore.getState().photos).toHaveLength(0);
  });

  it('a failing stats query never fails the photo load', async () => {
    serveLibrary(5);
    native.getLibraryStats.mockRejectedValueOnce(new Error('stats broke'));
    await expect(
      useGalleryStore.getState().load('initial'),
    ).resolves.toBeNull();
    expect(useGalleryStore.getState().status).toBe('ready');
    expect(useGalleryStore.getState().photos).toHaveLength(5);
  });

  it('returns the error for a failed refresh and keeps the list', async () => {
    serveLibrary(5);
    await useGalleryStore.getState().load('initial');
    native.getPhotos.mockRejectedValueOnce(new Error('boom'));
    const error = await useGalleryStore.getState().load('refresh');
    expect(error?.code).toBe('MEDIA_QUERY_FAILED');
    expect(useGalleryStore.getState().photos).toHaveLength(5);
    expect(useGalleryStore.getState().refreshing).toBe(false);
  });
});
