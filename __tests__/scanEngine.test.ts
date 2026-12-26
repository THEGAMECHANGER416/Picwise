import { AppState } from 'react-native';

import { clutterConfig } from '@/config/clutterConfig';
import { analyzePhoto } from '@/features/classifier/analyzePhoto';
import type { Classification } from '@/features/classifier/classifier';
import { holdClassifier } from '@/features/classifier/classifier';
import type { Photo } from '@/features/gallery/api/mediaLibrary';
import { usePhotoAccessStore } from '@/features/permissions/usePhotoAccess';
import { useDecisionsStore } from '@/features/scan/decisionsStore';
import {
  configureScan,
  keepScanningInBackground,
  pauseScan,
  resetScanEngineForTests,
  resumeScan,
  startScanEngine,
  useScanStatus,
} from '@/features/scan/scanEngine';
import {
  resetScanResultsForTests,
  useScanResultsStore,
} from '@/features/scan/scanResultsStore';
import { AppError } from '@/lib/errors';
import { storage } from '@/lib/storage';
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

const {
  maxAttemptsPerPhoto: MAX_ATTEMPTS,
  maxFailuresInARow: MAX_CONSECUTIVE_FAILURES,
} = clutterConfig.scan;
const PATHS = { model: '/m.gguf', mmproj: '/p.gguf' };
const MARCH = new Date(2026, 2, 10).getTime();
const FEB = new Date(2026, 1, 10).getTime();

const photo = (
  id: string,
  takenAt: number,
  name = `IMG_${id}.jpg`,
  sizeBytes = 1000,
): Photo => ({
  id,
  uri: `content://media/external/images/media/${id}`,
  width: 100,
  height: 100,
  sizeBytes,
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
  clutter: { probability: 0.8, isClutter: true, reasons: [] },
  inputTokens: 1,
  durationMs: 1,
  backend: 'cpu',
  imageSize: 'small',
};

const NOT_CLUTTER: Classification = {
  ...RESULT,
  kind: {
    label: 'camera photo',
    probabilities: {
      ...RESULT.kind.probabilities,
      'camera photo': 1,
      screenshot: 0,
    },
    modelProbabilities: {
      ...RESULT.kind.modelProbabilities,
      'camera photo': 1,
      screenshot: 0,
    },
  },
  subtype: { label: 'people', probability: 1, probabilities: { people: 1 } },
};

let library: Photo[] = [];
let releaseHold: jest.Mock;

function setLibrary(photos: Photo[]) {
  library = photos;
}

/** What Android does when photos are added or deleted. */
function libraryChanged() {
  const calls = media.onLibraryChanged.mock.calls;
  (calls[calls.length - 1]![0] as (at: number) => void)(Date.now());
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
  storage.remove('scan.inFlight');
  (AppState as { currentState: unknown }).currentState = 'active';
  analyze.mockReset().mockResolvedValue(RESULT);
  releaseHold = jest.fn();
  hold.mockReset().mockReturnValue(releaseHold);
  service.startService.mockReset().mockResolvedValue(true);
  service.stopService.mockClear();
  service.startKeepAlive.mockClear();
  service.stopKeepAlive.mockClear();
  // Small pages, so loading always takes several.
  media.getPhotos.mockReset().mockImplementation(async (_limit, cursor) => {
    const start = Number(cursor ?? 0);
    const end = start + 2;
    return {
      items: library.slice(start, end),
      nextCursor: end < library.length ? String(end) : null,
    };
  });
  setLibrary([]);
});

afterEach(() => jest.restoreAllMocks());
afterAll(() => resetScanEngineForTests());

describe('scan engine', () => {
  it('waits for the model, then scans the most space to win first', async () => {
    setLibrary([
      photo('small', MARCH),
      photo('cam', FEB, 'IMG_cam.jpg', 25_000_000),
      photo('shot', FEB, 'Screenshot_1.png'),
    ]);
    startScanEngine();
    configureScan({ paths: null, canRead: true });
    await settle();
    expect(status().phase).toBe('waiting-model');
    expect(status().library).toEqual({ count: 3, bytes: 25_002_000 });
    expect(analyze).not.toHaveBeenCalled();

    configureScan({ paths: PATHS, canRead: true });
    await settle();
    expect(scannedIds()).toEqual(['cam', 'shot', 'small']);
    expect(status().phase).toBe('done');
    // Never the GPU: it stalls the whole phone's display.
    expect(analyze.mock.calls.every(call => call[2].backend === 'cpu')).toBe(
      true,
    );
    expect(
      Object.keys(useScanResultsStore.getState().byMonth['2026-02'] ?? {}),
    ).toEqual(['cam', 'shot']);

    // Service, keep-alive and classifier hold wrap the work, and end with it.
    // The background service needs the user's tap.
    expect(service.startService).not.toHaveBeenCalled();
    expect(releaseHold).toHaveBeenCalled();
  });

  it('starts over when the library changes, also while loading it', async () => {
    setLibrary([photo('a', MARCH), photo('b', MARCH - 1), photo('c', FEB)]);
    let finish: (value: Classification) => void = () => undefined;
    analyze.mockImplementationOnce(
      () => new Promise(resolve => (finish = resolve)),
    );
    startScanEngine();
    configureScan({ paths: PATHS, canRead: true });
    await settle();
    expect(scannedIds()).toEqual(['a']);

    // 'b' is deleted elsewhere, a big 'd' arrives, in two events.
    useDecisionsStore.getState().decide(photo('b', MARCH - 1), 'delete');
    useDecisionsStore.getState().decide(photo('gone', MARCH), 'keep');
    setLibrary([
      photo('a', MARCH),
      photo('c', FEB),
      photo('d', FEB, 'IMG_d.jpg', 9_000),
    ]);
    libraryChanged();
    libraryChanged();
    finish(RESULT);
    await settle();
    expect(scannedIds()).toEqual(['a', 'd', 'c']);
    expect(status()).toMatchObject({ phase: 'done', library: { count: 3 } });
    // Gone photos leave Review; a keep is remembered (it may only be hidden).
    expect(useDecisionsStore.getState().marked.size).toBe(0);
    expect(useDecisionsStore.getState().kept.has('gone')).toBe(true);
    useDecisionsStore.getState().resetKept();
  });

  it('can retry when reading the library fails', async () => {
    setLibrary([photo('a', MARCH)]);
    startScanEngine();
    media.getPhotos.mockRejectedValue(new Error('no database'));
    configureScan({ paths: PATHS, canRead: true });
    await settle();
    expect(status()).toMatchObject({ phase: 'paused', pauseReason: 'error' });

    media.getPhotos.mockResolvedValue({ items: library, nextCursor: null });
    resumeScan();
    await settle();
    expect(scannedIds()).toEqual(['a']);
    expect(status().phase).toBe('done');
  });

  it('says in the notification when a batch is ready', async () => {
    jest.replaceProperty(clutterConfig, 'batch', { firstSize: 1, size: 2 });
    let now = 1_800_000_000_000;
    jest.spyOn(Date, 'now').mockImplementation(() => (now += 5_000));
    service.updateProgress.mockClear();
    setLibrary([photo('a', MARCH), photo('b', MARCH - 1)]);
    startScanEngine();
    analyze.mockImplementationOnce(async () => {
      await keepScanningInBackground();
      return RESULT;
    });
    configureScan({ paths: PATHS, canRead: true });
    await settle();
    const updates = service.updateProgress.mock.calls.map(([p]) => p);
    expect(updates[0]).toMatchObject({ title: 'Finding clutter', done: 1 });
    expect(updates[1]).toMatchObject({
      title: '2 photos ready to swipe',
      done: 2,
      total: 2,
    });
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

  it('stays done, whatever would pause it, when nothing is left', async () => {
    setLibrary([photo('a', MARCH)]);
    startScanEngine();
    configureScan({ paths: PATHS, canRead: true });
    await settle();
    const low = { batteryLevel: 10, charging: false, powerSave: true };
    powerListener()(low);
    await settle();
    expect(status()).toMatchObject({ phase: 'done', pauseReason: null });

    // Also after a relaunch, where the library is not loaded yet.
    resetScanEngineForTests();
    startScanEngine();
    await settle();
    powerListener()(low);
    configureScan({ paths: null, canRead: true });
    await settle();
    expect(status().phase).toBe('done');
    expect(scannedIds()).toEqual(['a']);
  });

  it('remembers scanned photos that are hidden for a while', async () => {
    const all = [photo('a', MARCH), photo('b', FEB), photo('clutter', FEB)];
    analyze.mockImplementation(async (p: Photo) =>
      p.id === 'clutter' ? RESULT : NOT_CLUTTER,
    );
    setLibrary(all);
    startScanEngine();
    configureScan({ paths: PATHS, canRead: true });
    await settle();
    analyze.mockClear();

    usePhotoAccessStore.setState({ access: 'limited' });
    setLibrary([all[0]!]);
    libraryChanged();
    await settle();
    usePhotoAccessStore.setState({ access: 'granted' });
    setLibrary(all);
    libraryChanged();
    await settle();
    // Its card would have had no photo to show, so only that one is gone.
    expect(scannedIds()).toEqual(['clutter']);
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
    setLibrary([photo('a', MARCH)]);
    startScanEngine();
    await settle();
    const saving = { batteryLevel: 50, charging: false, powerSave: true };
    powerListener()(saving);
    configureScan({ paths: PATHS, canRead: true });
    resumeScan();
    await settle();
    expect(status().phase).toBe('done');
    powerListener()({ ...saving, charging: true });
    powerListener()(saving);
    setLibrary([photo('a', MARCH), photo('b', MARCH)]);
    libraryChanged();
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

  it('finishes when many bad photos are retried at the end', async () => {
    const count = MAX_CONSECUTIVE_FAILURES + 1;
    // Never two bad ones in a row, until only their retries are left.
    setLibrary(
      Array.from({ length: count }, (_, i) => [
        photo(`bad${i}`, MARCH - 2 * i),
        photo(`good${i}`, MARCH - 2 * i - 1),
      ]).flat(),
    );
    analyze.mockImplementation(async (p: Photo) => {
      if (p.id.startsWith('bad')) {
        throw new AppError('CLASSIFY_FAILED');
      }
      return RESULT;
    });
    startScanEngine();
    configureScan({ paths: PATHS, canRead: true });
    await settle();
    await settle();
    expect(status()).toMatchObject({ phase: 'done', pauseReason: null });
    expect(analyze).toHaveBeenCalledTimes(count * MAX_ATTEMPTS + count);
  });

  it('scans new photos after an error that no longer matters', async () => {
    setLibrary(
      Array.from({ length: MAX_CONSECUTIVE_FAILURES }, (_, i) =>
        photo(String(i), MARCH - i),
      ),
    );
    analyze.mockRejectedValue(new AppError('CLASSIFY_FAILED'));
    startScanEngine();
    configureScan({ paths: PATHS, canRead: true });
    await settle();
    expect(status()).toMatchObject({ phase: 'paused', pauseReason: 'error' });

    // The photos behind it are deleted: nothing is left to scan.
    setLibrary([]);
    libraryChanged();
    await settle();
    expect(status()).toMatchObject({ phase: 'done', error: null });

    analyze.mockClear();
    analyze.mockResolvedValue(RESULT);
    setLibrary([photo('new', MARCH)]);
    libraryChanged();
    await settle();
    expect(scannedIds()).toEqual(['new']);
    expect(status().phase).toBe('done');
  });

  it('pauses when minimized without the service', async () => {
    setLibrary([photo('a', MARCH)]);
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

  describe('in the background', () => {
    let finish: (value: Classification) => void;
    const appState = (state: string) =>
      (
        (AppState.addEventListener as jest.Mock).mock.calls
          .filter(([event]) => event === 'change')
          .pop()![1] as (state: string) => void
      )(state);

    /** Two photos to scan; the first one is still being analyzed. */
    beforeEach(async () => {
      analyze.mockImplementationOnce(
        () => new Promise(resolve => (finish = resolve)),
      );
      setLibrary([photo('a', MARCH), photo('b', MARCH - 1)]);
      startScanEngine();
      configureScan({ paths: PATHS, canRead: true });
      await settle();
    });

    it('goes on once the user asked for it, for this scan only', async () => {
      expect(status().background).toBe(false);
      await keepScanningInBackground();
      expect(status().background).toBe(true);
      expect(service.startKeepAlive).toHaveBeenCalledTimes(1);

      appState('background');
      finish(RESULT);
      await settle();
      expect(status()).toMatchObject({ phase: 'done', background: false });
      expect(service.stopKeepAlive).toHaveBeenCalled();
      expect(service.stopService).toHaveBeenCalled();

      // New photos: a new scan, without the service.
      appState('active');
      setLibrary([...library, photo('c', MARCH)]);
      libraryChanged();
      await settle();
      expect(scannedIds()).toHaveLength(3);
      expect(service.startService).toHaveBeenCalledTimes(1);
    });

    it('still starts after the permission dialog covered the app', async () => {
      analyze.mockImplementationOnce(() => new Promise(() => undefined));
      appState('background'); // the dialog is up
      await keepScanningInBackground();
      expect(service.startService).not.toHaveBeenCalled();
      finish(RESULT);
      await settle();
      expect(status().pauseReason).toBe('background');
      appState('active');
      await settle();
      expect(status()).toMatchObject({ phase: 'scanning', background: true });
      expect(service.startService).toHaveBeenCalledTimes(1);
    });

    it('can be asked again when Android refused', async () => {
      service.startService.mockResolvedValueOnce(false);
      await keepScanningInBackground();
      expect(status().background).toBe(false);
      appState('active');
      await settle();
      expect(service.startService).toHaveBeenCalledTimes(1);
      await keepScanningInBackground();
      expect(status().background).toBe(true);
    });

    it('is forgotten when the user pauses', async () => {
      await keepScanningInBackground();
      pauseScan();
      finish(RESULT);
      await settle();
      expect(status().background).toBe(false);
      resumeScan();
      await settle();
      expect(service.startService).toHaveBeenCalledTimes(1);
    });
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
    // a: nothing ready yet; then each one during the photo before it.
    expect(prepared).toEqual([
      ['a', null],
      ['b', 'b'],
      ['c', 'c'],
    ]);
  });

  describe('when the app dies while scanning', () => {
    /** Starts scanning a photo, then "kills" the app in the middle of it. */
    async function dieOnce() {
      analyze.mockImplementationOnce(() => new Promise(() => undefined));
      startScanEngine();
      configureScan({ paths: PATHS, canRead: true });
      await settle();
      const inFlight = storage.getString('scan.inFlight');
      resetScanEngineForTests();
      expect(inFlight).toBeDefined();
    }

    it('pauses after several times in a row, until asked to retry', async () => {
      setLibrary([
        photo('a', MARCH),
        photo('b', MARCH - 1),
        photo('c', MARCH - 2),
      ]);
      for (let i = 0; i < clutterConfig.scan.maxCrashesInARow; i++) {
        await dieOnce();
      }
      analyze.mockClear();
      startScanEngine();
      configureScan({ paths: PATHS, canRead: true });
      await settle();
      expect(status()).toMatchObject({ phase: 'paused', pauseReason: 'error' });
      expect(status().error).not.toBeNull();
      expect(analyze).not.toHaveBeenCalled();

      // Launching again without scanning isn't another death, nor a pardon.
      resetScanEngineForTests();
      startScanEngine();
      configureScan({ paths: PATHS, canRead: true });
      await settle();
      expect(status().pauseReason).toBe('error');

      resumeScan();
      await settle();
      expect(status().phase).toBe('done');
      // The photo it died on each time is given up on; the rest is scanned.
      expect(scannedIds()).toEqual(['b', 'c']);
      expect(storage.getString('scan.inFlight')).toBeUndefined();
    });

    it('carries on after a single time', async () => {
      setLibrary([photo('a', MARCH), photo('b', MARCH - 1)]);
      await dieOnce();
      analyze.mockClear();
      startScanEngine();
      configureScan({ paths: PATHS, canRead: true });
      await settle();
      expect(status().phase).toBe('done');
      expect(scannedIds()).toEqual(['a', 'b']);
    });
  });

  describe('far enough ahead', () => {
    const { pauseWithReady, resumeWithReady } = clutterConfig.onBattery;
    const BATTERY = { batteryLevel: 80, charging: false, powerSave: false };
    const EXTRA = 5;
    const shots = Array.from({ length: pauseWithReady + EXTRA }, (_, i) =>
      photo(`s${i}`, MARCH - i, `Screenshot_${i}.png`),
    );
    /** Long enough for hundreds of photos. */
    const settleAll = async () => {
      for (let i = 0; i < 30; i++) {
        await settle();
      }
    };
    const swipe = (count: number) =>
      shots
        .filter(p => !useDecisionsStore.getState().kept.has(p.id))
        .slice(0, count)
        .forEach(p => useDecisionsStore.getState().decide(p, 'keep'));

    beforeEach(async () => {
      useDecisionsStore.setState({ kept: new Set(), marked: new Map() });
      setLibrary(shots);
      startScanEngine();
      await settle();
      powerListener()(BATTERY);
      configureScan({ paths: PATHS, canRead: true });
      await settleAll();
    });
    afterEach(() =>
      useDecisionsStore.setState({ kept: new Set(), marked: new Map() }),
    );

    it('pauses on battery, and goes on after enough swipes', async () => {
      expect(status()).toMatchObject({
        phase: 'paused',
        pauseReason: 'enough-ready',
      });
      expect(scannedIds()).toHaveLength(pauseWithReady);
      expect(releaseHold).toHaveBeenCalled();

      swipe(pauseWithReady - resumeWithReady - 1);
      await settle();
      expect(status().pauseReason).toBe('enough-ready');
      swipe(1);
      await settleAll();
      expect(status().phase).toBe('done');
      expect(scannedIds()).toHaveLength(shots.length);
    });

    it('also pauses after many photos, until some are swiped', async () => {
      jest.replaceProperty(clutterConfig, 'onBattery', {
        pauseWithReady: 1_000,
        resumeWithReady: 900,
        pauseAfterChecked: pauseWithReady + 2,
      });
      resumeScan();
      await settleAll();
      expect(status()).toMatchObject({
        phase: 'paused',
        pauseReason: 'enough-checked',
      });
      expect(scannedIds()).toHaveLength(pauseWithReady + 2);

      swipe(clutterConfig.batch.size - 1);
      await settle();
      expect(status().pauseReason).toBe('enough-checked');
      swipe(1);
      await settleAll();
      expect(status().phase).toBe('done');
    });

    it('checks everything once plugged in', async () => {
      powerListener()({ ...BATTERY, charging: true });
      await settleAll();
      expect(status().phase).toBe('done');
    });

    it('"Scan anyway" goes on, but a low battery still asks', async () => {
      analyze.mockImplementationOnce(async () => {
        powerListener()({ ...BATTERY, batteryLevel: 10 });
        return RESULT;
      });
      resumeScan();
      await settleAll();
      expect(status().pauseReason).toBe('low-battery');
      expect(scannedIds()).toHaveLength(pauseWithReady + 1);
      resumeScan();
      await settleAll();
      expect(status().phase).toBe('done');
    });
  });
});
