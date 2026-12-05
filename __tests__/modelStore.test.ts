import { AppState } from 'react-native';

import {
  POLL_INTERVAL_MS,
  resetModelStoreForTests,
  useModelStore,
} from '@/features/classifier/modelStore';
import NativeModelStore, {
  type NativeModelStatus,
} from '@/native/specs/NativeModelStore';

jest.mock('@/features/classifier/classifier', () => ({
  releaseClassifier: jest.fn(async () => undefined),
}));

const native = NativeModelStore as jest.Mocked<typeof NativeModelStore>;

const TOTAL = 1_302_661_472;
function nativeStatus(
  state: string,
  extra: Partial<NativeModelStatus> = {},
): NativeModelStatus {
  return {
    state,
    downloadedBytes: 0,
    totalBytes: TOTAL,
    errorCode: null,
    waitingForNetwork: false,
    directory: null,
    ...extra,
  };
}

async function flush() {
  for (let i = 0; i < 10; i++) {
    await Promise.resolve();
  }
}

const status = () => useModelStore.getState().status;

beforeEach(() => {
  jest.useFakeTimers();
  resetModelStoreForTests();
  (AppState as { currentState: unknown }).currentState = 'active';
  native.getStatus.mockReset();
  native.startDownload.mockReset();
  native.deleteModel.mockReset();
});

afterEach(() => {
  resetModelStoreForTests();
  jest.useRealTimers();
});

describe('model store', () => {
  it('passes the pinned manifest to native and exposes ready paths', async () => {
    native.getStatus.mockResolvedValue(
      nativeStatus('ready', {
        downloadedBytes: TOTAL,
        directory: '/files/models',
      }),
    );
    await useModelStore.getState().refresh();

    const files = native.getStatus.mock.calls[0]![0];
    expect(files.map(f => f.fileName)).toEqual([
      'd1-omni-600M-Q8_0.gguf',
      'mmproj-d1-omni-600M-Q8_0.gguf',
    ]);
    expect(files.every(f => f.url.includes('/resolve/8eb2d2a'))).toBe(true);
    expect(status()?.state).toBe('ready');
    expect(status()?.paths).toEqual({
      model: '/files/models/d1-omni-600M-Q8_0.gguf',
      mmproj: '/files/models/mmproj-d1-omni-600M-Q8_0.gguf',
    });
  });

  it('polls while downloading and stops once ready', async () => {
    native.getStatus
      .mockResolvedValueOnce(nativeStatus('absent'))
      .mockResolvedValueOnce(
        nativeStatus('downloading', { downloadedBytes: 100 }),
      )
      .mockResolvedValueOnce(nativeStatus('verifying'))
      .mockResolvedValue(nativeStatus('ready', { directory: '/files/models' }));
    native.startDownload.mockResolvedValue(undefined);

    await useModelStore.getState().refresh();
    await useModelStore.getState().startDownload();
    expect(status()?.state).toBe('downloading');

    jest.advanceTimersByTime(POLL_INTERVAL_MS);
    await flush();
    expect(status()?.state).toBe('verifying');

    jest.advanceTimersByTime(POLL_INTERVAL_MS);
    await flush();
    expect(status()?.state).toBe('ready');

    const calls = native.getStatus.mock.calls.length;
    jest.advanceTimersByTime(POLL_INTERVAL_MS * 5);
    await flush();
    expect(native.getStatus).toHaveBeenCalledTimes(calls);
  });

  it('does not poll while the app is in the background', async () => {
    (AppState as { currentState: unknown }).currentState = 'background';
    native.getStatus.mockResolvedValue(nativeStatus('downloading'));
    await useModelStore.getState().refresh();
    jest.advanceTimersByTime(POLL_INTERVAL_MS * 3);
    await flush();
    expect(native.getStatus).toHaveBeenCalledTimes(1);
  });

  it('maps native failures to app errors', async () => {
    native.getStatus.mockResolvedValue(
      nativeStatus('failed', { errorCode: 'E_CHECKSUM' }),
    );
    await useModelStore.getState().refresh();
    expect(status()?.error?.code).toBe('MODEL_DOWNLOAD_FAILED');

    native.startDownload.mockRejectedValueOnce(
      Object.assign(new Error('full'), { code: 'E_NO_SPACE' }),
    );
    await expect(
      useModelStore.getState().startDownload(),
    ).rejects.toMatchObject({ code: 'INSUFFICIENT_STORAGE' });
    expect(useModelStore.getState().busy).toBe(false);
  });

  it('a status read that started before a mutation is discarded', async () => {
    let finishStale!: (value: NativeModelStatus) => void;
    native.getStatus.mockReturnValueOnce(new Promise(r => (finishStale = r)));
    const stale = useModelStore.getState().refresh();

    native.getStatus.mockResolvedValue(nativeStatus('absent'));
    native.deleteModel.mockResolvedValue(undefined);
    await useModelStore.getState().deleteModel();
    expect(status()?.state).toBe('absent');

    finishStale(nativeStatus('ready', { directory: '/files/models' }));
    await stale;
    expect(status()?.state).toBe('absent');
  });

  it('frees the loaded model before deleting its files', async () => {
    const { releaseClassifier } = jest.requireMock(
      '@/features/classifier/classifier',
    );
    const order: string[] = [];
    releaseClassifier.mockImplementation(async () => order.push('release'));
    native.deleteModel.mockImplementation(async () => {
      order.push('delete');
    });
    native.getStatus.mockResolvedValue(nativeStatus('absent'));
    await useModelStore.getState().deleteModel();
    expect(order).toEqual(['release', 'delete']);
  });
});
