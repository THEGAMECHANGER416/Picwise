import { clutterConfig } from '@/config/clutterConfig';
import { useSettingsStore } from '@/store/useSettingsStore';

import type { PowerState } from './api/scanService';

/** Pauses that protect the battery; the user can scan anyway. */
export type PowerPauseReason = 'power-saving' | 'low-battery';

export interface PowerGuard {
  update: (state: PowerState) => void;
  /** Known to run on battery (false until the first update). */
  onBattery: () => boolean;
  /** Why the scan should wait for the battery, or null. */
  blocker: () => PowerPauseReason | null;
  /**
   * "Scan anyway", for the pause the user was shown. A concern hidden behind
   * another pause is not overridden: the user was never told.
   */
  override: (shown: string | null) => void;
  /** Asks again, e.g. after the setting changed. */
  clearOverride: () => void;
}

const UNKNOWN_POWER: PowerState = {
  batteryLevel: -1,
  charging: false,
  powerSave: false,
};

export function createPowerGuard(): PowerGuard {
  let power = UNKNOWN_POWER;
  /**
   * The battery pause the user chose to scan through. Holds only while that
   * same reason applies: plugging in clears it, and a low battery asks again
   * even if power saving was already overridden.
   */
  let overridden: PowerPauseReason | null = null;

  /**
   * Why the battery needs protecting right now, or null. Never while plugged
   * in: power saving can stay on during charging (Samsung keeps it on up to
   * 90%), but there is no battery to save then.
   */
  function concern(): PowerPauseReason | null {
    if (!useSettingsStore.getState().pauseOnLowBattery || power.charging) {
      return null;
    }
    if (
      power.batteryLevel >= 0 &&
      power.batteryLevel <= clutterConfig.scan.lowBatteryPercent
    ) {
      return 'low-battery';
    }
    return power.powerSave ? 'power-saving' : null;
  }

  return {
    update: state => {
      power = state;
      if (concern() !== overridden) {
        overridden = null;
      }
    },
    onBattery: () => power.batteryLevel >= 0 && !power.charging,
    blocker: () => {
      const reason = concern();
      return reason !== overridden ? reason : null;
    },
    override: shown => {
      const reason = concern();
      if (reason !== null && reason === shown) {
        overridden = reason;
      }
    },
    clearOverride: () => {
      overridden = null;
    },
  };
}
