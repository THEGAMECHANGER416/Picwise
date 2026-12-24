import { clutterConfig } from '@/config/clutterConfig';
import { getAppInfo } from '@/lib/appInfo';
import { logger } from '@/lib/logger';

/**
 * Which CPU cores the AI model may use.
 *
 * Left alone, llama.rn pins its threads to the 4 fastest cores, and ggml
 * busy-waits on them between steps. Those are exactly the cores Android
 * gives the UI thread and RenderThread, so a scan made every drag stutter.
 * Instead the fastest cores are left to the UI, and the model gets a few cores of
 * the next tier.
 */

type CoreLimits = typeof clutterConfig.cores;

/** The fastest cores, left to the UI thread and RenderThread. */
const reserved = (cores: number, { keepFastestFree }: CoreLimits) =>
  cores >= 6 ? keepFastestFree : Math.min(1, keepFastestFree);
/**
 * Only cores at least this fraction of the reference clock: ggml splits work
 * evenly, so one much slower core would hold back the others.
 */
const TIER = 0.9;

export interface InferenceCores {
  threads: number;
  /** Hex bitmask, core 0 = lowest bit (llama.rn's cpu_mask format). */
  mask: string;
}

/**
 * The cores to run on, from each core's max clock (index = core number), or
 * null when unknown (llama.rn then picks for itself).
 */
export function pickInferenceCores(
  frequencies: readonly number[],
  limits: CoreLimits = clutterConfig.cores,
): InferenceCores | null {
  if (frequencies.length === 0 || frequencies.some(f => !(f > 0))) {
    return null;
  }
  const byClock = frequencies
    .map((frequency, core) => ({ frequency, core }))
    // Fastest first; among equals the highest number first (on big.LITTLE
    // the fastest cores come last, and the scheduler favors them for the UI).
    .sort((a, b) => b.frequency - a.frequency || b.core - a.core);
  const candidates = byClock.slice(reserved(frequencies.length, limits));
  if (candidates.length === 0) {
    return null;
  }
  const floor = candidates[0]!.frequency * TIER;
  const cores = candidates
    .filter(c => c.frequency >= floor)
    .slice(0, limits.max)
    .map(c => c.core);
  return { threads: cores.length, mask: toHexMask(cores) };
}

/**
 * One bit per core, as hex (core 0 = lowest bit). Built digit by digit: a
 * phone can have more cores than a JS number has bits for bitwise math.
 */
function toHexMask(cores: readonly number[]): string {
  const digits: number[] = [];
  for (const core of cores) {
    const digit = Math.floor(core / 4);
    while (digits.length <= digit) {
      digits.push(0);
    }
    digits[digit]! += 2 ** (core % 4);
  }
  return `0x${digits
    .reverse()
    .map(d => d.toString(16))
    .join('')}`;
}

let cached: { cores: InferenceCores | null } | null = null;

/** This device's choice; computed once. */
export function inferenceCores(): InferenceCores | null {
  if (cached === null) {
    const cores = pickInferenceCores(getAppInfo().cpuMaxFrequencies ?? []);
    cached = { cores };
    logger.info('Classifier cores', { cores });
  }
  return cached.cores;
}
