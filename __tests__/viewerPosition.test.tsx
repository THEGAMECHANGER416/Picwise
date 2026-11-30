import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import type { Photo } from '@/features/gallery/api/mediaLibrary';
import type { PhotoPagerHandle } from '@/features/gallery/components/PhotoPager';
import { initialGalleryState } from '@/features/gallery/galleryReducer';
import { useGalleryStore } from '@/features/gallery/galleryStore';
import {
  useViewerPosition,
  type ViewerPosition,
} from '@/features/gallery/useViewerPosition';

const photo = (id: string): Photo => ({
  id,
  uri: `content://media/${id}`,
  width: 100,
  height: 100,
  sizeBytes: 10,
  takenAt: 0,
  mimeType: 'image/jpeg',
  bucket: 'Camera',
  name: `${id}.jpg`,
});
const list = (...ids: string[]) => ids.map(photo);

const pager = {
  jumpTo: jest.fn(),
  isMoving: jest.fn(() => false),
};
const pagerRef = { current: pager as PhotoPagerHandle };

let latest: ViewerPosition;
function Harness({ photos, id }: { photos: Photo[]; id: string }) {
  latest = useViewerPosition(photos, id, pagerRef);
  return null;
}

let renderer: ReactTestRenderer;
function open(photos: Photo[], id: string) {
  useGalleryStore.setState({ ...initialGalleryState, photos });
  act(() => {
    renderer = create(<Harness photos={photos} id={id} />);
  });
}
function update(photos: Photo[], id: string) {
  useGalleryStore.setState({ photos });
  act(() => renderer.update(<Harness photos={photos} id={id} />));
}

beforeEach(() => {
  pager.jumpTo.mockClear();
  pager.isMoving.mockReturnValue(false);
});
afterEach(() => act(() => renderer.unmount()));

describe('useViewerPosition', () => {
  it('opens on the tapped photo', () => {
    open(list('a', 'b', 'c'), 'b');
    expect(latest.initialIndex).toBe(1);
    expect(latest.current?.id).toBe('b');
    expect(latest.missingOnOpen).toBe(false);
  });

  it('flags a photo that is gone before the viewer opened', () => {
    open(list('a', 'b'), 'zzz');
    expect(latest.missingOnOpen).toBe(true);
  });

  it('follows its photo when others are inserted before it', () => {
    open(list('a', 'b', 'c'), 'b');
    update(list('new1', 'new2', 'a', 'b', 'c'), 'b');
    expect(latest.current?.id).toBe('b');
    expect(latest.currentIndex).toBe(3);
    expect(pager.jumpTo).toHaveBeenLastCalledWith(3);
  });

  it('shows the next photo when the current one is deleted', () => {
    open(list('a', 'b', 'c'), 'b');
    update(list('a', 'c'), 'b');
    expect(latest.current?.id).toBe('c');
    expect(pager.jumpTo).toHaveBeenLastCalledWith(1);
  });

  it('steps back when the last photo is deleted', () => {
    open(list('a', 'b', 'c'), 'c');
    update(list('a', 'b'), 'c');
    expect(latest.current?.id).toBe('b');
  });

  it("doesn't yank the pager while the user is swiping", () => {
    open(list('a', 'b', 'c'), 'b');
    pager.isMoving.mockReturnValue(true);
    update(list('x', 'a', 'b', 'c'), 'b');
    expect(pager.jumpTo).not.toHaveBeenCalled();
  });

  it('tracks swipes and clamps out-of-range positions', () => {
    open(list('a', 'b', 'c'), 'a');
    act(() => latest.onIndexChange(2));
    expect(latest.current?.id).toBe('c');
    act(() => latest.onIndexChange(99));
    expect(latest.current?.id).toBe('c');
  });
});
