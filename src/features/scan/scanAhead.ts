import { clutterConfig } from '@/config/clutterConfig';

/** Enough cards to swipe: the rest can wait for the charger. */
export type AheadPauseReason = 'enough-ready';

export interface AheadGuard {
  /**
   * Whether the scan is far enough ahead of the user to stop, given how many
   * photos are ready to swipe. Pauses at `pauseWithReady` and goes on at
   * `resumeWithReady`: with a gap between them, a single swipe doesn't load
   * the AI again for one photo.
   */
  blocker: (ready: number, onBattery: boolean) => AheadPauseReason | null;
  /** "Scan anyway": holds until the phone is plugged in. */
  override: (shown: string | null) => void;
}

export function createAheadGuard(): AheadGuard {
  let full = false;
  let overridden = false;
  return {
    blocker: (ready, onBattery) => {
      if (!onBattery) {
        full = false;
        overridden = false;
        return null;
      }
      const { pauseWithReady, resumeWithReady } = clutterConfig.onBattery;
      full = ready >= (full ? resumeWithReady + 1 : pauseWithReady);
      return full && !overridden ? 'enough-ready' : null;
    },
    override: shown => {
      if (shown === 'enough-ready') {
        overridden = true;
      }
    },
  };
}
