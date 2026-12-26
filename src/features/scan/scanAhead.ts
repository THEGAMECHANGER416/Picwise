import { clutterConfig } from '@/config/clutterConfig';

/** The scan is far enough ahead of the swiping: the rest can wait. */
export type AheadPauseReason =
  /** Enough cards to swipe. */
  | 'enough-ready'
  /** Many photos checked since the user last swiped a batch. */
  | 'enough-checked';

export interface AheadGuard {
  /**
   * Whether the scan is far enough ahead of the user to stop, given how many
   * photos are ready to swipe:
   * - Pauses at `pauseWithReady` and goes on at `resumeWithReady`: with a gap
   *   between them, a single swipe doesn't load the AI again for one photo.
   * - Pauses after `pauseAfterChecked` photos, however little clutter they
   *   held, and goes on once a batch is swiped (or all there is to swipe).
   */
  blocker: (ready: number, onBattery: boolean) => AheadPauseReason | null;
  /** The AI worked on a photo. */
  photoChecked: () => void;
  /** The user decided about this many photos. */
  photosSwiped: (count: number) => void;
  /** "Scan anyway", for the pause shown: holds until the phone is plugged in. */
  override: (shown: string | null) => void;
}

export function createAheadGuard(): AheadGuard {
  let full = false;
  /** Both since the scan last had a reason to go on. */
  let checked = 0;
  let swiped = 0;
  const overridden = new Set<string>();
  return {
    blocker: (ready, onBattery) => {
      if (!onBattery) {
        full = false;
        checked = 0;
        swiped = 0;
        overridden.clear();
        return null;
      }
      const { pauseWithReady, resumeWithReady, pauseAfterChecked } =
        clutterConfig.onBattery;
      full = ready >= (full ? resumeWithReady + 1 : pauseWithReady);
      if (full && !overridden.has('enough-ready')) {
        return 'enough-ready';
      }
      if (checked < pauseAfterChecked || overridden.has('enough-checked')) {
        return null;
      }
      if (
        swiped >= clutterConfig.batch.size ||
        (swiped > 0 && ready === 0) // nothing left to swipe
      ) {
        checked = 0;
        swiped = 0;
        return null;
      }
      return 'enough-checked';
    },
    photoChecked: () => {
      checked += 1;
    },
    photosSwiped: count => {
      swiped += count;
    },
    override: shown => {
      if (shown === 'enough-ready' || shown === 'enough-checked') {
        overridden.add(shown);
      }
    },
  };
}
