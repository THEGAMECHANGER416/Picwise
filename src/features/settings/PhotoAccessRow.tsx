import React from 'react';

import { ListRow } from '@/components';
import { ShieldAlert, ShieldCheck } from '@/components/icons';
import type { PhotoAccess } from '@/features/permissions/photoPermission';
import {
  canReadPhotos,
  usePhotoAccess,
} from '@/features/permissions/usePhotoAccess';

const LABELS: Record<PhotoAccess, string> = {
  granted: 'All photos',
  limited: 'Selected photos',
  denied: 'Not allowed',
  blocked: 'Off',
  unavailable: 'Unavailable',
};

/** Live permission status; opens system settings (the only place to change it). */
export function PhotoAccessRow() {
  const { access, openSettings } = usePhotoAccess();
  const ok = canReadPhotos(access);

  return (
    <ListRow
      icon={ok ? ShieldCheck : ShieldAlert}
      iconColor={ok ? 'textSecondary' : 'warning'}
      title="Photo access"
      subtitle="Change in system settings"
      value={access ? LABELS[access] : undefined}
      onPress={openSettings}
    />
  );
}
