import type { Photo } from '@/features/gallery/api/mediaLibrary';
import { orderForScan, scanValue } from '@/features/scan/scanQueue';

const MB = 1_000_000;
const CHANCES = { screenshot: 0.8, shared: 0.7, other: 0.4, camera: 0.1 };

const photo = (
  id: string,
  bucket: string,
  sizeBytes: number,
  takenAt = 0,
): Photo => ({
  id,
  uri: `content://media/external/images/media/${id}`,
  width: 100,
  height: 100,
  sizeBytes,
  takenAt,
  mimeType: 'image/jpeg',
  bucket,
  name: `${id}.jpg`,
});

const order = (photos: Photo[]) => orderForScan(photos, CHANCES).map(p => p.id);

describe('scan order', () => {
  it('is worth the size times the chance of clutter', () => {
    expect(scanValue(photo('a', 'Screenshots', 10), CHANCES)).toBe(8);
    expect(scanValue(photo('a', 'WhatsApp Images', 10), CHANCES)).toBe(7);
    expect(scanValue(photo('a', 'Edits', 10), CHANCES)).toBe(4);
    expect(scanValue(photo('a', 'Camera', 10), CHANCES)).toBe(1);
    expect(scanValue(photo('a', 'Camera', -1), CHANCES)).toBe(0);
  });

  it('starts with large likely clutter, not the largest photos', () => {
    expect(
      order([
        photo('camera', 'Camera', 25 * MB),
        photo('tiny', 'Screenshots', 0.1 * MB),
        photo('shared', 'WhatsApp Images', 8 * MB),
      ]),
    ).toEqual(['shared', 'camera', 'tiny']);
  });

  it('goes newest first between equals, and handles unknown sizes', () => {
    expect(
      order([
        photo('unknown', 'Screenshots', 0),
        photo('old', 'Camera', MB, 1),
        photo('new', 'Camera', MB, 2),
      ]),
    ).toEqual(['new', 'old', 'unknown']);
  });
});
