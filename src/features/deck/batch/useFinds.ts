import { useMemo } from 'react';

import { useDecisionsStore } from '@/features/scan/decisionsStore';
import { checkedCount, type Finds, pendingFinds } from '@/features/scan/finds';
import { useScanResultsStore } from '@/features/scan/scanResultsStore';

import { outsideBatch, targetSize } from './batchModel';
import { useBatchStore } from './batchStore';

/*
 * Live numbers of the scan. These re-render their component when something
 * is found: use them in the part that shows the number, not a whole screen.
 */

/** All clutter still to decide on, the open batch included. */
export function usePendingFinds(): Finds {
  const kept = useDecisionsStore(s => s.kept);
  const marked = useDecisionsStore(s => s.marked);
  return useScanResultsStore(s =>
    pendingFinds(s.byMonth, { kept, marked }, Date.now()),
  );
}

/**
 * How far the next batch is. `afterOpenBatch`: seen from a batch that is still
 * being swiped (the one after it is never the first).
 */
export function useNextBatch({ afterOpenBatch = false } = {}): {
  found: number;
  target: number;
} {
  const { photos: finds } = usePendingFinds();
  const photos = useBatchStore(s => s.photos);
  const swiped = useBatchStore(s => s.swiped);
  const completed = useBatchStore(s => s.completed);
  const found = useMemo(
    () => outsideBatch(finds, { photos, swiped }).length,
    [finds, photos, swiped],
  );
  const target = targetSize(afterOpenBatch ? completed + 1 : completed);
  return useMemo(() => ({ found, target }), [found, target]);
}

/** Photos the AI is done with. */
export function useCheckedCount(): number {
  return useScanResultsStore(s => checkedCount(s.byMonth, Date.now()));
}
