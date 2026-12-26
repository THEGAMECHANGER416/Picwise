import {
  formatBytes,
  formatCount,
  formatImageType,
  formatMegapixels,
} from '@/lib/format';

describe('formatBytes (SI, like Android Settings)', () => {
  it.each([
    [0, '0 B'],
    [-5, '0 B'],
    [Number.NaN, '0 B'],
    [999, '999 B'],
    [1000, '1.0 KB'],
    [2_500_000, '2.5 MB'],
    [38_612_000_000, '39 GB'],
    [4_200_000_000, '4.2 GB'],
    [1.2e15, '1200 TB'],
    // Rounding must carry into the next unit, never print "1000 KB".
    [999_999, '1.0 MB'],
    [9_960, '10 KB'],
  ])('%p → %p', (bytes, expected) => {
    expect(formatBytes(bytes)).toBe(expected);
  });
});

describe('formatCount', () => {
  it('groups thousands', () => {
    expect(formatCount(12480)).toMatch(/12.480/);
  });
});

describe('formatImageType / formatMegapixels', () => {
  it('names image formats', () => {
    expect(formatImageType('image/jpeg')).toBe('JPEG');
    expect(formatImageType('image/heic')).toBe('HEIC');
    expect(formatImageType('image/svg+xml')).toBe('SVG');
    expect(formatImageType('image/*')).toBe('Image');
    expect(formatImageType('')).toBe('Image');
  });

  it('computes megapixels', () => {
    expect(formatMegapixels(4032, 3024)).toBe('12.2 MP');
  });
});
