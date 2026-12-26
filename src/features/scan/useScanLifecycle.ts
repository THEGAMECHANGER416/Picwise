import { useEffect, useRef } from 'react';

import { useModelStatus } from '@/features/classifier/modelStore';
import {
  canReadPhotos,
  usePhotoAccess,
  usePhotoAccessStore,
} from '@/features/permissions/usePhotoAccess';

import { configureScan, rescanAll, startScanEngine } from './scanEngine';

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

  // Other photos may be shared now, which Android doesn't announce as a
  // library change: 'limited' ↔ 'granted', or a new "Select photos" choice
  // (same status; see useGallerySync, which does this for the gallery).
  const epoch = usePhotoAccessStore(s => s.epoch);
  const seen = useRef({ access, epoch });
  useEffect(() => {
    const previous = seen.current;
    seen.current = { access, epoch };
    const scopeChanged =
      previous.access !== access ||
      (access === 'limited' && previous.epoch !== epoch);
    if (readable && canReadPhotos(previous.access) && scopeChanged) {
      rescanAll();
    }
  }, [readable, access, epoch]);
}
