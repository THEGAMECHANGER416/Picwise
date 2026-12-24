import { pickInferenceCores } from '@/features/classifier/inferenceCores';

describe('pickInferenceCores', () => {
  it('takes as many of the slower cores as allowed, never the fast ones', () => {
    // Galaxy M53: 6 little + 2 big.
    const ghz = [2, 2, 2, 2, 2, 2, 2.4, 2.4].map(g => g * 1e6);
    expect(pickInferenceCores(ghz, { max: 4, keepFastestFree: 2 })).toEqual({
      threads: 4,
      mask: '0x3c',
    });
    expect(pickInferenceCores(ghz, { max: 3, keepFastestFree: 2 })).toEqual({
      threads: 3,
      mask: '0x38',
    });
  });

  it('leaves the two fastest cores to the UI (1 prime + 4 mid + 3 little)', () => {
    // Snapdragon 7-series layout.
    const ghz = [1.84, 1.84, 1.84, 2.4, 2.4, 2.4, 2.4, 2.8].map(g => g * 1e6);
    // Prime (7) and one mid (6) stay free; three mids (3, 4, 5) work.
    expect(pickInferenceCores(ghz)).toEqual({ threads: 3, mask: '0x38' });
  });

  it('never mixes in a slower tier', () => {
    // 4 big + 4 little: two big left after reserving two.
    const ghz = [1.8, 1.8, 1.8, 1.8, 2.4, 2.4, 2.4, 2.4].map(g => g * 1e6);
    expect(pickInferenceCores(ghz)).toEqual({ threads: 2, mask: '0x30' });
  });

  it('reserves one core on small CPUs', () => {
    expect(pickInferenceCores([2e6, 2e6, 2e6, 2e6])).toEqual({
      threads: 3,
      mask: '0x7',
    });
  });

  it('builds masks past 32 cores', () => {
    const freqs = Array.from({ length: 40 }, (_, i) => (i >= 36 ? 3e6 : 2e6));
    // 39 and 38 reserved; 37 and 36 next, then the 2 GHz tier is too slow.
    expect(pickInferenceCores(freqs)).toEqual({
      threads: 2,
      mask: '0x3000000000',
    });
  });

  it('gives up when the layout is unknown', () => {
    expect(pickInferenceCores([])).toBeNull();
    expect(pickInferenceCores([2e6, 0, 2e6, 2e6])).toBeNull();
    expect(pickInferenceCores([2e6])).toBeNull();
  });
});
