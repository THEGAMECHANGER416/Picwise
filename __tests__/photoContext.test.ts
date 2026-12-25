import {
  buildPhotoContext,
  describeAge,
  readHints,
} from '@/features/classifier/photoContext';

const NOW = new Date(2026, 11, 2, 12).getTime();
const DAY = 24 * 60 * 60 * 1000;

describe('photo context', () => {
  it('gives the model the details, with the age in words', () => {
    const context = buildPhotoContext(
      {
        name: 'PXL_20240312_181502.jpg',
        bucket: 'Camera',
        takenAt: new Date(2024, 2, 12, 18).getTime(),
        sizeBytes: 1000,
      },
      NOW,
    );
    expect(context.state).toEqual({
      file_name: 'PXL_20240312_181502.jpg',
      album: 'Camera',
      taken: '2024-03-12',
      age: '2 years old',
    });
    expect(context.ageDays).toBeGreaterThan(990);
    expect(context.hints).toEqual({
      screenshot: false,
      sharedFrom: null,
      camera: true,
    });
  });

  it('handles today, future and unknown dates', () => {
    expect(
      buildPhotoContext(
        { name: 'a.jpg', bucket: '', takenAt: NOW, sizeBytes: 1000 },
        NOW,
      ).state.age,
    ).toBe('taken today');
    expect(
      buildPhotoContext(
        { name: 'a.jpg', bucket: '', takenAt: NOW + DAY, sizeBytes: 1000 },
        NOW,
      ).ageDays,
    ).toBe(0);
    const unknown = buildPhotoContext(
      { name: 'a.jpg', bucket: '', takenAt: 0, sizeBytes: 1000 },
      NOW,
    );
    expect(unknown.state.taken).toBe('unknown');
    expect(unknown.ageDays).toBe(0);
  });

  it('describes ages', () => {
    expect(describeAge(0.5)).toBe('today');
    expect(describeAge(1)).toBe('1 day');
    expect(describeAge(12)).toBe('12 days');
    expect(describeAge(45)).toBe('1 month');
    expect(describeAge(400)).toBe('1 year');
    expect(describeAge(800)).toBe('2 years');
  });

  it('reads hints from file names and albums', () => {
    expect(readHints('Screenshot_20240101-101010.png', 'Screenshots')).toEqual({
      screenshot: true,
      sharedFrom: null,
      camera: false,
    });
    expect(readHints('photo.png', 'Screenshots').screenshot).toBe(true);
    // WhatsApp names look like camera names; they are shared, not camera.
    expect(readHints('IMG-20230101-WA0001.jpg', 'WhatsApp Images')).toEqual({
      screenshot: false,
      sharedFrom: 'WhatsApp',
      camera: false,
    });
    expect(readHints('IMG-20230101-WA0001.jpg', '').sharedFrom).toBe(
      'WhatsApp',
    );
    expect(readHints('FB_IMG_1700000000.jpg', '').sharedFrom).toBe('Facebook');
    expect(readHints('cat.jpg', 'Download').sharedFrom).toBe('Downloads');
    expect(readHints('IMG_20240101_101010.jpg', 'Camera').camera).toBe(true);
    expect(readHints('random.jpg', 'Pictures')).toEqual({
      screenshot: false,
      sharedFrom: null,
      camera: false,
    });
  });
});
