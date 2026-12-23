import type { Photo } from '@/features/gallery/api/mediaLibrary';
import {
  orderMonths,
  orderPhotos,
  scanPriority,
} from '@/features/scan/scanQueue';

const photo = (
  id: string,
  name: string,
  bucket: string,
  takenAt: number,
): Photo => ({
  id,
  uri: `content://media/external/images/media/${id}`,
  width: 100,
  height: 100,
  sizeBytes: 1000,
  takenAt,
  mimeType: 'image/jpeg',
  bucket,
  name,
});

describe('orderMonths', () => {
  it('goes newest first', () => {
    expect(orderMonths(['2025-01', '2026-03', '2025-12'], null)).toEqual([
      '2026-03',
      '2025-12',
      '2025-01',
    ]);
  });

  it('puts the focused month first', () => {
    expect(orderMonths(['2025-01', '2026-03', '2025-12'], '2025-01')).toEqual([
      '2025-01',
      '2026-03',
      '2025-12',
    ]);
  });

  it('ignores a focus that has no photos', () => {
    expect(orderMonths(['2026-03'], '1999-01')).toEqual(['2026-03']);
  });
});

describe('orderPhotos', () => {
  it('scans likely clutter first, then newest first', () => {
    const camera = photo('1', 'IMG_20260301_101010.jpg', 'Camera', 300);
    const older = photo('2', 'IMG_20260302_101010.jpg', 'Camera', 100);
    const shot = photo('3', 'Screenshot_20260303.png', 'Screenshots', 50);
    const whatsapp = photo(
      '4',
      'IMG-20260303-WA0001.jpg',
      'WhatsApp Images',
      10,
    );
    const other = photo('5', 'edited.jpg', 'Edits', 200);

    expect(
      orderPhotos([camera, older, shot, whatsapp, other]).map(p => p.id),
    ).toEqual(['3', '4', '5', '1', '2']);
  });

  it('ranks by hints', () => {
    expect(scanPriority({ name: 'Screenshot_1.png', bucket: '' })).toBe(0);
    expect(scanPriority({ name: 'x.jpg', bucket: 'Telegram' })).toBe(1);
    expect(scanPriority({ name: 'x.jpg', bucket: 'Edits' })).toBe(2);
    expect(scanPriority({ name: 'PXL_20240101_1.jpg', bucket: 'Camera' })).toBe(
      3,
    );
  });
});
