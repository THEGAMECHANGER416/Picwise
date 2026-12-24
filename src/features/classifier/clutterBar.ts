import { clutterConfig } from '@/config/clutterConfig';

/** Decimal, like formatBytes and Android's own storage screens. */
const BYTES_PER_MB = 1_000_000;

/**
 * P(clutter) at or above which a photo is called clutter. The larger the
 * photo, the lower the bar: it frees more, so a less certain suggestion is
 * still worth a swipe. What people care about most (people, pets, IDs) keeps
 * the normal bar at any size.
 */
export function clutterBar(
  sizeBytes: number,
  topSubtype: string,
  config = clutterConfig.clutterBar,
): number {
  const { normal, large, largeStartsAtMB, largeFullAtMB } = config;
  const megabytes = sizeBytes / BYTES_PER_MB;
  if (
    !(megabytes > largeStartsAtMB) ||
    config.alwaysNormal.some(subtype => subtype === topSubtype)
  ) {
    return normal;
  }
  if (megabytes >= largeFullAtMB) {
    return large;
  }
  const share =
    (megabytes - largeStartsAtMB) / (largeFullAtMB - largeStartsAtMB);
  return normal + (large - normal) * share;
}
