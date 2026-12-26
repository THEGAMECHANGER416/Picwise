import { formatBytes } from '@/lib/format';

import type { ModelStatus } from './api/modelFiles';

/** 0…1 share of the download that is done. */
export function downloadFraction(status: ModelStatus): number {
  return status.totalBytes > 0
    ? Math.min(1, status.downloadedBytes / status.totalBytes)
    : 0;
}

/** Formats a 0…1 probability or share as a whole percentage ("42%"). */
export function formatPercent(fraction: number): string {
  return `${Math.round(fraction * 100)}%`;
}

/** One line describing a download in progress, or null when there is none. */
export function describeProgress(status: ModelStatus): string | null {
  switch (status.state) {
    case 'downloading':
      return status.waitingForNetwork
        ? 'Waiting for a network connection…'
        : `Downloading ${formatPercent(
            downloadFraction(status),
          )} · ${formatBytes(status.downloadedBytes)} of ${formatBytes(
            status.totalBytes,
          )}`;
    case 'verifying':
      return 'Checking the download…';
    default:
      return null;
  }
}
