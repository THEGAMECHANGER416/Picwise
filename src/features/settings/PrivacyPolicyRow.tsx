import React from 'react';
import { Linking } from 'react-native';

import { ListRow, toast } from '@/components';
import { ShieldCheck } from '@/components/icons';

/** PRIVACY.md on the main branch; the Play Store listing links to it too. */
export const PRIVACY_POLICY_URL =
  'https://github.com/THEGAMECHANGER416/Picwise/blob/main/PRIVACY.md';

export function PrivacyPolicyRow() {
  const open = () =>
    Linking.openURL(PRIVACY_POLICY_URL).catch(() =>
      toast.show("Couldn't open the privacy policy", 'error'),
    );
  return (
    <ListRow
      icon={ShieldCheck}
      title="Privacy policy"
      subtitle="Opens in your browser"
      onPress={open}
    />
  );
}
