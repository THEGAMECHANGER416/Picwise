import type { Subtype } from '@/features/classifier/questions';

/**
 * Every number that shapes how Picwise finds and shows clutter. Change a
 * value here and nothing else needs to change: the code, the texts and the
 * tests read it from here.
 *
 * Tuned elsewhere on purpose: how likely each kind of photo is to be clutter
 * (classifier/clutterScore.ts), and animation timings (next to their
 * animation).
 */
export interface ClutterConfig {
  /** Cards come in batches: the deck opens once one is full. */
  readonly batch: {
    /** Cards in the very first batch. Less than `size` = a shorter first wait. */
    readonly firstSize: number;
    /** Cards in every batch after that. */
    readonly size: number;
  };
  /**
   * What the AI checks first: the most space it can expect to win, which is
   * a photo's size times these chances (0-1) that it is clutter, guessed
   * from its file name and album alone. They only set the order; the AI
   * still decides about every photo.
   */
  readonly scanOrder: {
    readonly screenshot: number;
    /** From a messaging or social app, or downloaded. */
    readonly shared: number;
    readonly camera: number;
    readonly other: number;
  };
  /**
   * How sure (0-1) the AI must be that a photo is clutter to suggest it.
   * Changes apply to photos already scanned, without scanning them again.
   */
  readonly clutterBar: {
    readonly normal: number;
    /** For very large photos: they free more, so less certainty is enough. */
    readonly large: number;
    /** The bar starts dropping from `normal` above this size… */
    readonly largeStartsAtMB: number;
    /** …and reaches `large` at this one. */
    readonly largeFullAtMB: number;
    /** What a photo shows that always keeps the `normal` bar. */
    readonly alwaysNormal: readonly Subtype[];
  };
  /**
   * The processor cores the AI runs on. Applies when the model loads next
   * (restart the app). Which ones exactly: classifier/inferenceCores.ts.
   */
  readonly cores: {
    /** At most this many. Fewer = cooler and less battery an hour, but slower. */
    readonly max: number;
    /** The fastest ones, left to the screen (1 on phones under 6 cores). */
    readonly keepFastestFree: number;
  };
  /**
   * Unplugged, the scan only works this far ahead of the swiping: checking
   * the whole library at once takes a large part of the battery. Plugged in,
   * it checks everything.
   */
  readonly onBattery: {
    /** Pauses with this many photos ready to swipe… */
    readonly pauseWithReady: number;
    /** …and goes on once this few are left. */
    readonly resumeWithReady: number;
    /**
     * Also pauses after checking this many photos, for libraries with little
     * clutter; goes on once a batch is swiped.
     */
    readonly pauseAfterChecked: number;
  };
  readonly scan: {
    /** Unplugged at or under this, the scan pauses. */
    readonly lowBatteryPercent: number;
    /** Different photos in a row, after which the scan pauses. */
    readonly maxFailuresInARow: number;
    /** A photo that failed this often is skipped from then on. */
    readonly maxAttemptsPerPhoto: number;
    /** The app dying this often in a row while scanning pauses the scan. */
    readonly maxCrashesInARow: number;
    /** The AI waits this long after a swipe, so cards move smoothly… */
    readonly quietAfterSwipeMs: number;
    /** …but never longer than this in one go. */
    readonly maxQuietWaitMs: number;
    /** The notification is updated at most this often. */
    readonly notificationEveryMs: number;
    /** Results are saved in groups, at most this often. */
    readonly saveResultsEveryMs: number;
  };
}

export const clutterConfig: ClutterConfig = {
  batch: { firstSize: 20, size: 20 },
  scanOrder: { screenshot: 0.8, shared: 0.7, other: 0.4, camera: 0.1 },
  clutterBar: {
    normal: 0.5,
    large: 0.3,
    largeStartsAtMB: 3,
    largeFullAtMB: 10,
    alwaysNormal: ['people', 'pets', 'id'],
  },
  cores: { max: 2, keepFastestFree: 2 },
  onBattery: {
    pauseWithReady: 200,
    resumeWithReady: 80,
    pauseAfterChecked: 500,
  },
  scan: {
    lowBatteryPercent: 15,
    maxFailuresInARow: 5,
    maxAttemptsPerPhoto: 3,
    maxCrashesInARow: 3,
    quietAfterSwipeMs: 450,
    maxQuietWaitMs: 4_000,
    notificationEveryMs: 1_000,
    saveResultsEveryMs: 5_000,
  },
};
