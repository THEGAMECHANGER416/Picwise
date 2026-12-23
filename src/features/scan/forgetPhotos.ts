import { useDecisionsStore } from './decisionsStore';
import { useScanResultsStore } from './scanResultsStore';

/**
 * Photos that no longer exist (deleted here or in another app): drops their
 * marks, keeps and scan results, so they can't come back as deck cards or
 * sit in Review.
 */
export function forgetPhotos(ids: ReadonlySet<string>): void {
  if (ids.size === 0) {
    return;
  }
  useDecisionsStore.getState().forget(ids);
  useScanResultsStore.getState().remove(ids);
}
