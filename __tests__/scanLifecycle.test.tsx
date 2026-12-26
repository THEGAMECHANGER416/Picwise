import React from 'react';
import { act, create } from 'react-test-renderer';

import { usePhotoAccessStore } from '@/features/permissions/usePhotoAccess';
import { rescanAll } from '@/features/scan/scanEngine';
import { useScanLifecycle } from '@/features/scan/useScanLifecycle';

jest.mock('@/features/scan/scanEngine', () => ({
  configureScan: jest.fn(),
  rescanAll: jest.fn(),
  startScanEngine: jest.fn(),
}));

function Host() {
  useScanLifecycle(true);
  return null;
}

const setAccess = (access: 'limited' | 'granted', epoch: number) =>
  act(async () => usePhotoAccessStore.setState({ access, epoch }));

it('reads the library again when other photos may be shared', async () => {
  usePhotoAccessStore.setState({ access: 'limited', epoch: 1 });
  let host!: ReturnType<typeof create>;
  await act(async () => {
    host = create(<Host />);
  });
  expect(rescanAll).not.toHaveBeenCalled();

  await setAccess('limited', 2); // a new "Select photos" choice
  expect(rescanAll).toHaveBeenCalledTimes(1);
  await setAccess('granted', 3); // "Allow all"
  expect(rescanAll).toHaveBeenCalledTimes(2);
  await setAccess('granted', 4); // just another check: nothing changed
  expect(rescanAll).toHaveBeenCalledTimes(2);
  await act(async () => host.unmount());
});
