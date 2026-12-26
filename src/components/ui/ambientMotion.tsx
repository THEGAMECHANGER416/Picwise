import { createContext, useContext } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

const ScreenVisibleContext = createContext(true);

/** Tells the content below whether its screen is in view and not moving. */
export const ScreenVisibleProvider = ScreenVisibleContext.Provider;

/**
 * Whether endless, decorative animations (pulses, sheens) may run: not with
 * "reduce motion" on, and not on a screen that is covered, or sliding in or out.
 *
 * Every animated frame commits the one view tree all screens share. A loop
 * left running under another screen therefore slows down that screen's own
 * updates, and drains the battery for something nobody sees. Every endless
 * `withRepeat` must be started only while this is true.
 */
export function useAmbientMotion(): boolean {
  const reduceMotion = useReducedMotion();
  const visible = useContext(ScreenVisibleContext);
  return visible && !reduceMotion;
}
