import { clutterConfig } from '@/config/clutterConfig';
import { clutterBar } from '@/features/classifier/clutterBar';

const MB = 1_000_000;

describe('clutterConfig has values that make sense', () => {
  const { batch, scanOrder, clutterBar: bar, scan } = clutterConfig;

  it('batches', () => {
    for (const size of [batch.firstSize, batch.size]) {
      expect(Number.isInteger(size)).toBe(true);
      expect(size).toBeGreaterThanOrEqual(1);
    }
  });

  it.each(Object.entries(scanOrder))('chance of clutter: %s', (_, chance) => {
    expect(chance).toBeGreaterThan(0);
    expect(chance).toBeLessThanOrEqual(1);
  });

  it('clutter bar', () => {
    expect(bar.large).toBeGreaterThan(0);
    expect(bar.large).toBeLessThanOrEqual(bar.normal);
    expect(bar.normal).toBeLessThanOrEqual(1);
    expect(bar.largeStartsAtMB).toBeGreaterThanOrEqual(0);
    expect(bar.largeFullAtMB).toBeGreaterThanOrEqual(bar.largeStartsAtMB);
  });

  it('cores', () => {
    const { max, keepFastestFree } = clutterConfig.cores;
    expect(max).toBeGreaterThanOrEqual(1);
    // Without a free fast core, the screen stutters while the AI works.
    expect(keepFastestFree).toBeGreaterThanOrEqual(1);
  });

  it('scanning ahead on battery', () => {
    const { pauseWithReady, resumeWithReady } = clutterConfig.onBattery;
    // It must go on before the user runs out of cards for a batch.
    expect(resumeWithReady).toBeGreaterThanOrEqual(batch.size);
    expect(pauseWithReady).toBeGreaterThan(resumeWithReady);
    // Room to fill a batch even when only some of the photos are clutter.
    expect(clutterConfig.onBattery.pauseAfterChecked).toBeGreaterThanOrEqual(
      batch.size * 5,
    );
  });

  it('scan limits', () => {
    expect(scan.lowBatteryPercent).toBeGreaterThanOrEqual(0);
    expect(scan.lowBatteryPercent).toBeLessThan(100);
    expect(scan.maxFailuresInARow).toBeGreaterThanOrEqual(1);
    expect(scan.maxAttemptsPerPhoto).toBeGreaterThanOrEqual(1);
    // Closing the app mid-photo looks like a crash: never pause for one.
    expect(scan.maxCrashesInARow).toBeGreaterThanOrEqual(2);
    expect(scan.maxQuietWaitMs).toBeGreaterThan(scan.quietAfterSwipeMs);
  });
});

describe('clutterBar', () => {
  const config = {
    normal: 0.5,
    large: 0.3,
    largeStartsAtMB: 3,
    largeFullAtMB: 10,
    alwaysNormal: ['people'] as const,
  };
  const at = (megabytes: number, subtype = 'food') =>
    clutterBar(megabytes * MB, subtype, config);

  it('drops evenly between the two sizes', () => {
    expect(at(0)).toBe(0.5);
    expect(at(3)).toBe(0.5);
    expect(at(6.5)).toBeCloseTo(0.4);
    expect(at(10)).toBe(0.3);
    expect(at(80)).toBe(0.3);
  });

  it('never drops for what matters most, or without a size', () => {
    expect(at(80, 'people')).toBe(0.5);
    expect(at(NaN)).toBe(0.5);
  });

  it('can be a single step', () => {
    const step = { ...config, largeStartsAtMB: 5, largeFullAtMB: 5 };
    expect(clutterBar(5 * MB, 'food', step)).toBe(0.5);
    expect(clutterBar(5.1 * MB, 'food', step)).toBe(0.3);
  });
});
