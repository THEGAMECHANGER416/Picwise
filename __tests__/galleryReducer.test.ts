import type { Photo } from '@/features/gallery/api/mediaLibrary';
import {
  galleryReducer,
  initialGalleryState,
} from '@/features/gallery/galleryReducer';
import { AppError } from '@/lib/errors';

const photo = (id: string): Photo => ({
  id,
  uri: `content://media/${id}`,
  width: 100,
  height: 100,
  sizeBytes: 1000,
  takenAt: 0,
  mimeType: 'image/jpeg',
  bucket: 'Camera',
  name: `IMG_${id}.jpg`,
});

const stats = { count: 3, totalBytes: 3000 };

describe('galleryReducer', () => {
  it('loads the first page', () => {
    const loading = galleryReducer(initialGalleryState, { type: 'load/start' });
    expect(loading.status).toBe('loading');

    const ready = galleryReducer(loading, {
      type: 'load/success',
      page: { items: [photo('1'), photo('2')], nextCursor: 'c1' },
    });
    expect(ready).toMatchObject({
      status: 'ready',
      cursor: 'c1',
      hasMore: true,
    });
    expect(ready.photos).toHaveLength(2);
  });

  it('appends pages and stops when the cursor runs out', () => {
    let state = galleryReducer(initialGalleryState, {
      type: 'load/success',
      page: { items: [photo('1')], nextCursor: 'c1' },
    });
    state = galleryReducer(state, { type: 'more/start' });
    expect(state.loadingMore).toBe(true);

    state = galleryReducer(state, {
      type: 'more/success',
      page: { items: [photo('2')], nextCursor: null },
    });
    expect(state.photos.map(p => p.id)).toEqual(['1', '2']);
    expect(state.hasMore).toBe(false);
    expect(state.loadingMore).toBe(false);
  });

  it('keeps loaded photos when a background refresh fails', () => {
    let state = galleryReducer(initialGalleryState, {
      type: 'load/success',
      page: { items: [photo('1')], nextCursor: null },
    });
    state = galleryReducer(state, { type: 'refresh/start' });
    state = galleryReducer(state, {
      type: 'load/failure',
      error: new AppError('MEDIA_QUERY_FAILED'),
    });
    expect(state.status).toBe('ready');
    expect(state.photos).toHaveLength(1);
    expect(state.refreshing).toBe(false);
  });

  it('shows an error when the first load fails', () => {
    const state = galleryReducer(
      galleryReducer(initialGalleryState, { type: 'load/start' }),
      { type: 'load/failure', error: new AppError('PERMISSION_DENIED') },
    );
    expect(state.status).toBe('error');
    expect(state.error?.code).toBe('PERMISSION_DENIED');
  });

  it('a failed next page keeps the list and allows retry', () => {
    let state = galleryReducer(initialGalleryState, {
      type: 'load/success',
      page: { items: [photo('1')], nextCursor: 'c1' },
    });
    state = galleryReducer(state, { type: 'more/start' });
    state = galleryReducer(state, { type: 'more/failure' });
    expect(state.loadingMore).toBe(false);
    expect(state.hasMore).toBe(true);
    expect(state.photos).toHaveLength(1);
  });
});

describe('galleryReducer photos/removed', () => {
  it('removes photos and adjusts stats', () => {
    let state = galleryReducer(initialGalleryState, {
      type: 'load/success',
      page: { items: [photo('1'), photo('2'), photo('3')], nextCursor: null },
    });
    state = galleryReducer(state, { type: 'stats/success', stats });
    state = galleryReducer(state, {
      type: 'photos/removed',
      ids: new Set(['1', '3']),
    });
    expect(state.photos.map(p => p.id)).toEqual(['2']);
    expect(state.stats).toEqual({ count: 1, totalBytes: 1000 });
  });

  it('is a no-op (same state) when nothing matches', () => {
    const state = galleryReducer(initialGalleryState, {
      type: 'load/success',
      page: { items: [photo('1')], nextCursor: null },
    });
    expect(
      galleryReducer(state, { type: 'photos/removed', ids: new Set(['x']) }),
    ).toBe(state);
  });
});

describe('galleryReducer reconciliation', () => {
  const loaded = (items: Photo[]) =>
    galleryReducer(initialGalleryState, {
      type: 'load/success',
      page: { items, nextCursor: null },
    });

  it('keeps the same array when a reload changed nothing', () => {
    const state = loaded([photo('1'), photo('2')]);
    const next = galleryReducer(state, {
      type: 'load/success',
      page: { items: [photo('1'), photo('2')], nextCursor: null },
    });
    expect(next.photos).toBe(state.photos);
  });

  it('reuses unchanged photo objects and replaces changed ones', () => {
    const state = loaded([photo('1'), photo('2')]);
    const edited = { ...photo('2'), sizeBytes: 5 };
    const next = galleryReducer(state, {
      type: 'load/success',
      page: { items: [photo('0'), photo('1'), edited], nextCursor: null },
    });
    expect(next.photos[1]).toBe(state.photos[0]);
    expect(next.photos[2]).toBe(edited);
  });

  it('drops duplicate ids within a reload and across appended pages', () => {
    let state = galleryReducer(initialGalleryState, {
      type: 'load/success',
      page: { items: [photo('1'), photo('1'), photo('2')], nextCursor: 'c' },
    });
    expect(state.photos.map(p => p.id)).toEqual(['1', '2']);
    state = galleryReducer(state, {
      type: 'more/success',
      page: { items: [photo('2'), photo('3')], nextCursor: null },
    });
    expect(state.photos.map(p => p.id)).toEqual(['1', '2', '3']);
  });
});

describe('galleryReducer sync lifecycle', () => {
  it('stores stats independently of pages', () => {
    const state = galleryReducer(initialGalleryState, {
      type: 'stats/success',
      stats,
    });
    expect(state.stats).toEqual(stats);
    expect(state.status).toBe('idle');
  });

  it('clears stuck progress flags when requests are cancelled', () => {
    let state = galleryReducer(initialGalleryState, { type: 'refresh/start' });
    state = galleryReducer(state, { type: 'more/start' });
    state = galleryReducer(state, { type: 'sync/cancelled' });
    expect(state.refreshing).toBe(false);
    expect(state.loadingMore).toBe(false);
  });

  it('forgets everything on reset', () => {
    const state = galleryReducer(
      galleryReducer(initialGalleryState, {
        type: 'load/success',
        page: { items: [photo('1')], nextCursor: null },
      }),
      { type: 'sync/reset' },
    );
    expect(state).toEqual(initialGalleryState);
  });

  it('a refresh clears the previous error', () => {
    let state = galleryReducer(initialGalleryState, {
      type: 'load/failure',
      error: new AppError('MEDIA_QUERY_FAILED'),
    });
    state = galleryReducer(state, { type: 'refresh/start' });
    expect(state.error).toBeNull();
  });
});
