import { clutterConfig } from '@/config/clutterConfig';
import { formatBytes, formatCount } from '@/lib/format';

import type { ScanProgress } from './api/scanService';
import { useDecisionsStore } from './decisionsStore';
import { checkedCount, pendingFinds } from './finds';
import type { LibraryTotals } from './libraryIndex';
import { useScanResultsStore } from './scanResultsStore';

/** What the notification says while the scan runs. */
export function describeScan(library: LibraryTotals | null): ScanProgress {
  const total = library?.count ?? 0;
  if (total === 0) {
    return { title: 'Finding clutter', text: '', done: 0, total: 0 };
  }
  const now = Date.now();
  const { byMonth } = useScanResultsStore.getState();
  const done = Math.min(checkedCount(byMonth, now), total);
  const pending = pendingFinds(byMonth, useDecisionsStore.getState(), now);
  const found = pending.photos.length;
  return {
    title:
      found >= clutterConfig.batch.size
        ? `${formatCount(found)} photos ready to swipe`
        : 'Finding clutter',
    text: `${formatCount(done)} of ${formatCount(
      total,
    )} checked · ${formatBytes(pending.bytes)} found`,
    done,
    total,
  };
}
