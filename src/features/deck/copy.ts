import { clutterConfig } from '@/config/clutterConfig';
import type { PauseReason } from '@/features/scan/scanEngine';
import { formatCount } from '@/lib/format';

/** "1 photo", "1,815 photos". */
export function photoCount(count: number): string {
  return `${formatCount(count)} photo${count === 1 ? '' : 's'}`;
}

/** How a paused scan is explained, and the button that continues it. */
export interface PauseCopy {
  /** One line, for the strip under the header. */
  short: string;
  /** For the deck's empty card. */
  long: string;
  /** Label of the button calling resumeScan(); null: it resumes by itself. */
  action: string | null;
}

export const PAUSE_COPY: Record<PauseReason, PauseCopy> = {
  user: {
    short: 'Scan paused',
    long: 'You paused the scan. It picks up right where it left off.',
    action: 'Resume',
  },
  'power-saving': {
    short: 'Paused while power saving is on',
    long: "Your phone's power saving mode is on. The scan continues when you plug in or turn it off, or you can scan now.",
    action: 'Scan anyway',
  },
  'low-battery': {
    short: 'Paused, battery is low',
    long: 'Your battery is low. The scan continues when you plug in, or you can scan now.',
    action: 'Scan anyway',
  },
  'enough-ready': {
    short: 'Enough to swipe for now, saving battery',
    long: 'You have plenty to swipe, so the scan is saving your battery. It continues as you swipe, or when you open Picwise while charging.',
    action: 'Scan anyway',
  },
  'enough-checked': {
    short: 'Taking a break to save battery',
    long: `The scan takes a break after ${formatCount(
      clutterConfig.onBattery.pauseAfterChecked,
    )} photos to save your battery. It continues after you swipe some, or when you open Picwise while charging.`,
    action: 'Scan anyway',
  },
  background: {
    short: 'Paused while Picwise is closed',
    long: 'The scan picks up right where it left off.',
    action: null,
  },
  error: {
    short: 'Scan stopped',
    long: 'Something went wrong while scanning.',
    action: 'Retry',
  },
};
