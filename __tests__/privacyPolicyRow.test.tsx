import React from 'react';
import { Linking } from 'react-native';
import { act, create } from 'react-test-renderer';

import { ListRow, toast } from '@/components';
import {
  PRIVACY_POLICY_URL,
  PrivacyPolicyRow,
} from '@/features/settings/PrivacyPolicyRow';

it('opens the policy, and says so when no browser can', async () => {
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  const show = jest.spyOn(toast, 'show').mockImplementation(() => undefined);
  let row!: ReturnType<typeof create>;
  await act(async () => {
    row = create(<PrivacyPolicyRow />);
  });
  const press = () =>
    act(async () => row.root.findByType(ListRow).props.onPress());

  await press();
  expect(openURL).toHaveBeenCalledWith(PRIVACY_POLICY_URL);
  expect(show).not.toHaveBeenCalled();

  openURL.mockRejectedValueOnce(new Error('no browser'));
  await press();
  expect(show).toHaveBeenCalledWith(expect.any(String), 'error');
  await act(async () => row.unmount());
});
