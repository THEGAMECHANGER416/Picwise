import * as permission from '@/features/permissions/photoPermission';
import { usePhotoAccessStore } from '@/features/permissions/usePhotoAccess';

jest.mock('@/features/permissions/photoPermission', () => ({
  ...jest.requireActual('@/features/permissions/photoPermission'),
  checkPhotoAccess: jest.fn(),
  requestPhotoAccess: jest.fn(),
}));

const check = permission.checkPhotoAccess as jest.Mock;
const request = permission.requestPhotoAccess as jest.Mock;

beforeEach(() => {
  usePhotoAccessStore.setState({ access: null, epoch: 0 });
  check.mockReset();
  request.mockReset();
});

describe('photo access store', () => {
  it("keeps 'blocked' when Android's check can only say 'denied'", async () => {
    request.mockResolvedValueOnce('blocked');
    await usePhotoAccessStore.getState().request();
    check.mockResolvedValueOnce('denied');
    await usePhotoAccessStore.getState().refresh();
    expect(usePhotoAccessStore.getState().access).toBe('blocked');

    check.mockResolvedValueOnce('granted');
    await usePhotoAccessStore.getState().refresh();
    expect(usePhotoAccessStore.getState().access).toBe('granted');
  });

  it('a check during a request does not overwrite its result', async () => {
    let finish!: (value: permission.PhotoAccess) => void;
    request.mockReturnValueOnce(new Promise(r => (finish = r)));
    const pending = usePhotoAccessStore.getState().request();
    check.mockResolvedValueOnce('denied');
    await usePhotoAccessStore.getState().refresh(); // system dialog resumed us
    finish('granted');
    await pending;
    expect(usePhotoAccessStore.getState().access).toBe('granted');
  });

  it('a failed check keeps the last known status', async () => {
    usePhotoAccessStore.setState({ access: 'granted' });
    check.mockRejectedValueOnce(new Error('native hiccup'));
    await expect(usePhotoAccessStore.getState().refresh()).resolves.toBe(
      'granted',
    );
    expect(usePhotoAccessStore.getState().access).toBe('granted');
  });

  it('bumps the epoch on every completed check (limited re-selection)', async () => {
    check.mockResolvedValue('limited');
    await usePhotoAccessStore.getState().refresh();
    await usePhotoAccessStore.getState().refresh();
    expect(usePhotoAccessStore.getState().epoch).toBe(2);
  });
});
