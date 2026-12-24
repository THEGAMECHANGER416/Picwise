import { AppState } from 'react-native';

import { analyzePhoto } from '@/features/classifier/analyzePhoto';
import type { Classification } from '@/features/classifier/classifier';
import { holdClassifier } from '@/features/classifier/classifier';
import type { Photo } from '@/features/gallery/api/mediaLibrary';
import { monthKeyOf, monthRange } from '@/features/scan/months';
import {
  configureScan,
  MAX_CONSECUTIVE_FAILURES,
  pauseScan,
  resetScanEngineForTests,
  resumeScan,
  setScanFocus,
  startScanEngine,
  useScanStatus,
} from '@/features/scan/scanEngine';
import { MAX_ATTEMPTS } from '@/features/scan/scanRecord';
import {
  resetScanResultsForTests,
  useScanResultsStore,
} from '@/features/scan/scanResultsStore';
import { AppError } from '@/lib/errors';
import NativeMediaLibrary from '@/native/specs/NativeMediaLibrary';
import NativeScanService, {
  type NativePowerState,
} from '@/native/specs/NativeScanService';

jest.mock('@/features/classifier/analyzePhoto', () => ({
  analyzePhoto: jest.fn(),
  preparePhoto: jest.fn((p: { id: string }) => ({
    photoId: p.id,
    maxDimension: 512,
    file: Promise.resolve(`/cache/${p.id}.jpg`),
  })),
  discardPrepared: jest.fn(),
}));
jest.mock('@/features/classifier/classifier', () => ({
  holdClassifier: jest.fn(),
}));

const analyze = analyzePhoto as jest.Mock;
const hold = holdClassifier as jest.Mock;
const media = NativeMediaLibrary as jest.Mocked<typeof NativeMediaLibrary>;
const service = NativeScanService as jest.Mocked<typeof NativeScanService>;

const PATHS = { model: '/m.gguf', mmproj: '/p.gguf' };
const MARCH = new Date(2026, 2, 10).getTime();
const FEB = new Date(2026, 1, 10).getTime();

const photo = (id: string, takenAt: number, name = `IMG_${id}.jpg`): Photo => ({
  id,
  uri: `content://media/external/images/media/${id}`,
  width: 100,
  height: 100,
  sizeBytes: 1000,
  takenAt,
  mimeType: 'image/jpeg',
  bucket: name.startsWith('Screenshot') ? 'Screenshots' : 'Camera',
  name,
});

const RESULT: Classification = {
  kind: {
    label: 'screenshot',
    probabilities: {
      'camera photo': 0,
      screenshot: 1,
      graphic: 0,
      document: 0,
    },
    modelProbabilities: {
      'camera photo': 0,
      screenshot: 1,
      graphic: 0,
      document: 0,
    },
  },
  subtype: { label: 'chat', probability: 1, probabilities: { chat: 1 } },
  quality: null,
  clutter: { probability: 0.8, reasons: [] },
  inputTokens: 1,
  durationMs: 1,
  backend: 'cpu',
  imageSize: 'small',
};

let library: Photo[] = [];
let releaseHold: jest.Mock;

function setLibrary(photos: Photo[]) {
  library = photos;
  const months = new Map<string, { count: number; totalBytes: number }>();
  for (const p of photos) {
    const key = monthKeyOf(p.takenAt);
    const entry = months.get(key) ?? { count: 0, totalBytes: 0 };
    months.set(key, {
      count: entry.count + 1,
      totalBytes: entry.totalBytes + p.sizeBytes,
    });
  }
  media.getMonthSummaries.mockResolvedValue(
    [...months.entries()]
      .sort(([a], [b]) => (a < b ? 1 : -1))
      .map(([month, stats]) => ({ month, ...stats })),
  );
}

/** Lets the engine's promise chains run to rest. */
async function settle() {
  for (let i = 0; i < 30; i++) {
    await new Promise<void>(resolve => setImmediate(resolve));
  }
}

function powerListener(): (state: NativePowerState) => void {
  const calls = service.onPowerStateChanged.mock.calls;
  return calls[calls.length - 1]![0] as (state: NativePowerState) => void;
}

const scannedIds = () => analyze.mock.calls.map(([p]) => (p as Photo).id);
const status = () => useScanStatus.getState();

beforeEach(() => {
  // Failures are logged on purpose; keep the output readable.
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  resetScanEngineForTests();
  resetScanResultsForTests();
  (AppState as { currentState: unknown }).currentState = 'active';
  analyze.mockReset().mockResolvedValue(RESULT);
  releaseHold = jest.fn();
  hold.mockReset().mockReturnValue(releaseHold);
  service.startService.mockClear();
  service.stopService.mockClear();
  service.startKeepAlive.mockClear();
  service.stopKeepAlive.mockClear();
  media.getPhotosInRange.mockImplementation(async (startMs, endMs) => ({
    items: library.filter(p => p.takenAt >= startMs && p.takenAt < endMs),
    nextCursor: null,
  }));
  setLibrary([]);
});

afterEach(() => jest.restoreAllMocks());
afterAll(() => resetScanEngineForTests());

describe('scan engine', () => {
  it('waits for the model, then scans newest month first, clutter first', async () => {
    setLibrary([
      photo('feb', FEB),
      photo('cam', MARCH),
      photo('shot', MARCH - 1000, 'Screenshot_1.png'),
    ]);
    startScanEngine();
    configureScan({ paths: null, canRead: true });
    await settle();
    expect(status().phase).toBe('waiting-model');
    expect(status().months?.map(m => m.month)).toEqual(['2026-03', '2026-02']);
    expect(analyze).not.toHaveBeenCalled();

    configureScan({ paths: PATHS, canRead: true });
    await settle();
    expect(scannedIds()).toEqual(['shot', 'cam', 'feb']);
    expect(status().phase).toBe('done');
    // Never the GPU: it stalls the whole phone's display.
    expect(analyze.mock.calls.every(call => call[2].backend === 'cpu')).toBe(
      true,
    );
    expect(
      Object.keys(useScanResultsStore.getState().byMonth['2026-03'] ?? {}),
    ).toEqual(['shot', 'cam']);

    // Service, keep-alive and classifier hold wrap the work, and end with it.
    expect(service.startService).toHaveBeenCalledTimes(1);
    expect(service.startKeepAlive).toHaveBeenCalledTimes(1);
    expect(service.stopKeepAlive).toHaveBeenCalled();
    expect(service.stopService).toHaveBeenCalled();
    expect(releaseHold).toHaveBeenCalled();
  });

  it('scans the focused month first', async () => {
    setLibrary([photo('mar', MARCH), photo('feb', FEB)]);
    startScanEngine();
    setScanFocus('2026-02');
    configureScan({ paths: PATHS, canRead: true });
    await settle();
    expect(scannedIds()).toEqual(['feb', 'mar']);
  });

  it('does not scan again what was already scanned', async () => {
    setLibrary([photo('a', MARCH)]);
    startScanEngine();
    configureScan({ paths: PATHS, canRead: true });
    await settle();
    resetScanEngineForTests(); // a relaunch: results are kept
    startScanEngine();
    configureScan({ paths: PATHS, canRead: true });
    await settle();
    expect(scannedIds()).toEqual(['a']);
    expect(status().phase).toBe('done');
  });

  it('pauses on low battery and resumes when charging', async () => {
    setLibrary([photo('a', MARCH), photo('b', MARCH - 1)]);
    service.getPowerState.mockResolvedValueOnce({
      batteryLevel: 10,
      charging: false,
      powerSave: false,
    });
    startScanEngine();
    configureScan({ paths: PATHS, canRead: true });
    await settle();
    // The first photo may have started before the power state arrived.
    expect(status()).toMatchObject({
      phase: 'paused',
      pauseReason: 'low-battery',
    });
    const before = analyze.mock.calls.length;
    expect(before).toBeLessThan(2);

    powerListener()({
      batteryLevel: 10,
      charging: true,
      powerSave: false,
    });
    await settle();
    expect(status().phase).toBe('done');
    expect(new Set(scannedIds())).toEqual(new Set(['a', 'b']));
  });

  it('scans while plugged in, even with power saving on', async () => {
    setLibrary([photo('a', MARCH)]);
    startScanEngine();
    await settle();
    powerListener()({ batteryLevel: 68, charging: true, powerSave: true });
    configureScan({ paths: PATHS, canRead: true });
    await settle();
    expect(status().phase).toBe('done');
    expect(scannedIds()).toEqual(['a']);
  });

  it('"Scan anyway" overrides power saving, but a low battery asks again', async () => {
    setLibrary([photo('a', MARCH), photo('b', MARCH - 1)]);
    let finishFirst: (value: Classification) => void = () => undefined;
    analyze.mockImplementationOnce(
      () => new Promise(resolve => (finishFirst = resolve)),
    );
    startScanEngine();
    await settle();
    powerListener()({ batteryLevel: 50, charging: false, powerSave: true });
    configureScan({ paths: PATHS, canRead: true });
    await settle();
    expect(analyze).not.toHaveBeenCalled();

    resumeScan();
    await settle();
    // A level change with the same reason keeps the override.
    powerListener()({ batteryLevel: 49, charging: false, powerSave: true });
    await settle();
    expect(status().phase).toBe('scanning');

    powerListener()({ batteryLevel: 15, charging: false, powerSave: true });
    finishFirst(RESULT);
    await settle();
    expect(status()).toMatchObject({
      phase: 'paused',
      pauseReason: 'low-battery',
    });
    expect(scannedIds()).toHaveLength(1);

    resumeScan();
    await settle();
    expect(status().phase).toBe('done');
  });

  it('forgets "Scan anyway" once the phone was plugged in', async () => {
    startScanEngine();
    await settle();
    const saving = { batteryLevel: 50, charging: false, powerSave: true };
    powerListener()(saving);
    configureScan({ paths: PATHS, canRead: true });
    resumeScan();
    await settle();
    expect(status().phase).toBe('done'); // nothing to scan
    powerListener()({ ...saving, charging: true });
    powerListener()(saving);
    await settle();
    expect(status()).toMatchObject({
      phase: 'paused',
      pauseReason: 'power-saving',
    });
  });

  it('Resume after a manual pause does not override a low battery', async () => {
    setLibrary([photo('a', MARCH)]);
    startScanEngine();
    await settle();
    pauseScan();
    configureScan({ paths: PATHS, canRead: true });
    powerListener()({ batteryLevel: 10, charging: false, powerSave: false });
    await settle();
    expect(status()).toMatchObject({ phase: 'paused', pauseReason: 'user' });

    resumeScan();
    await settle();
    expect(status()).toMatchObject({
      phase: 'paused',
      pauseReason: 'low-battery',
    });
    expect(analyze).not.toHaveBeenCalled();

    resumeScan();
    await settle();
    expect(status().phase).toBe('done');
  });

  it('pauses on power saving when unplugged', async () => {
    setLibrary([photo('a', MARCH)]);
    startScanEngine();
    await settle();
    powerListener()({
      batteryLevel: 90,
      charging: false,
      powerSave: true,
    });
    configureScan({ paths: PATHS, canRead: true });
    await settle();
    expect(status()).toMatchObject({
      phase: 'paused',
      pauseReason: 'power-saving',
    });
    expect(analyze).not.toHaveBeenCalled();
  });

  it('stops for a user pause, and resumes', async () => {
    setLibrary([photo('a', MARCH), photo('b', MARCH - 1)]);
    let finishFirst: (value: Classification) => void = () => undefined;
    analyze.mockImplementationOnce(
      () => new Promise(resolve => (finishFirst = resolve)),
    );
    startScanEngine();
    configureScan({ paths: PATHS, canRead: true });
    await settle();
    pauseScan();
    finishFirst(RESULT);
    await settle();
    expect(scannedIds()).toHaveLength(1); // the running photo finished
    expect(status()).toMatchObject({ phase: 'paused', pauseReason: 'user' });

    resumeScan();
    await settle();
    expect(scannedIds()).toHaveLength(2);
    expect(status().phase).toBe('done');
  });

  it('retries a failing photo later and gives up after a few attempts', async () => {
    setLibrary([photo('bad', MARCH), photo('good', MARCH - 1)]);
    analyze.mockImplementation(async (p: Photo) => {
      if (p.id === 'bad') {
        throw new AppError('CLASSIFY_FAILED');
      }
      return RESULT;
    });
    startScanEngine();
    configureScan({ paths: PATHS, canRead: true });
    await settle();
    // bad, good (the failure moved to the back), then bad's retries.
    expect(scannedIds()).toEqual([
      'bad',
      'good',
      ...Array(MAX_ATTEMPTS - 1).fill('bad'),
    ]);
    expect(status().phase).toBe('done');
    expect(
      useScanResultsStore.getState().byMonth['2026-03']?.bad,
    ).toMatchObject({ status: 'failed', attempts: MAX_ATTEMPTS });
  });

  it('pauses after too many failures in a row', async () => {
    setLibrary(
      Array.from({ length: MAX_CONSECUTIVE_FAILURES + 3 }, (_, i) =>
        photo(String(i), MARCH - i),
      ),
    );
    analyze.mockRejectedValue(new AppError('CLASSIFY_FAILED'));
    startScanEngine();
    configureScan({ paths: PATHS, canRead: true });
    await settle();
    expect(analyze).toHaveBeenCalledTimes(MAX_CONSECUTIVE_FAILURES);
    expect(status()).toMatchObject({ phase: 'paused', pauseReason: 'error' });
    expect(status().error?.code).toBe('CLASSIFY_FAILED');

    analyze.mockResolvedValue(RESULT);
    resumeScan();
    await settle();
    expect(status().phase).toBe('done');
  });

  it('pauses when minimized without the service', async () => {
    setLibrary([photo('a', MARCH)]);
    service.startService.mockResolvedValueOnce(false); // Android refused
    let finish: (value: Classification) => void = () => undefined;
    analyze.mockImplementationOnce(
      () => new Promise(resolve => (finish = resolve)),
    );
    analyze.mockResolvedValue(RESULT);
    setLibrary([photo('a', MARCH), photo('b', MARCH - 1)]);
    startScanEngine();
    configureScan({ paths: PATHS, canRead: true });
    await settle();

    const listener = (AppState.addEventListener as jest.Mock).mock.calls
      .filter(([event]) => event === 'change')
      .pop()![1] as (state: string) => void;
    listener('background');
    finish(RESULT);
    await settle();
    expect(status()).toMatchObject({
      phase: 'paused',
      pauseReason: 'background',
    });
    expect(scannedIds()).toHaveLength(1);

    listener('active');
    await settle();
    expect(status().phase).toBe('done');
  });

  it('exports the next photo while the current one is analyzed', async () => {
    setLibrary([photo('a', MARCH), photo('b', MARCH - 1), photo('c', FEB)]);
    startScanEngine();
    configureScan({ paths: PATHS, canRead: true });
    await settle();
    const prepared = analyze.mock.calls.map(([p, , options]) => [
      (p as Photo).id,
      options.prepared?.photoId ?? null,
    ]);
    // a: nothing ready yet; b: prefetched during a; c: another month.
    expect(prepared).toEqual([
      ['a', null],
      ['b', 'b'],
      ['c', null],
    ]);
  });

  it('only reads the range of a month', async () => {
    setLibrary([photo('a', MARCH)]);
    startScanEngine();
    configureScan({ paths: PATHS, canRead: true });
    await settle();
    const { startMs, endMs } = monthRange('2026-03');
    expect(media.getPhotosInRange).toHaveBeenCalledWith(
      startMs,
      endMs,
      expect.any(Number),
      null,
    );
  });
});
