import { useEffect } from 'react';

import { useModelStatus } from '@/features/classifier/modelStore';
import {
  canReadPhotos,
  usePhotoAccess,
} from '@/features/permissions/usePhotoAccess';

import { configureScan, startScanEngine } from './scanEngine';

/**
 * Runs the background scan while the main app is shown: starts the engine
 * once, and tells it whenever the model or photo access changes. Mount once
 * (RootNavigator), with `enabled` false during onboarding.
 */
export function useScanLifecycle(enabled: boolean): void {
  const { status } = useModelStatus();
  const { access } = usePhotoAccess();
  const ready = status?.state === 'ready' ? status.paths : null;
  // By value: every status read makes a new paths object.
  const model = ready?.model ?? null;
  const mmproj = ready?.mmproj ?? null;
  const readable = enabled && canReadPhotos(access);

  useEffect(() => {
    if (enabled) {
      startScanEngine();
    }
  }, [enabled]);

  useEffect(() => {
    if (enabled) {
      configureScan({
        paths: model !== null && mmproj !== null ? { model, mmproj } : null,
        canRead: readable,
      });
    }
  }, [enabled, model, mmproj, readable]);
}
