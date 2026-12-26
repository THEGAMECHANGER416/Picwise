import { useCallback } from 'react';
import { useNavigation } from '@react-navigation/native';

import type { RootStackParamList } from './types';
import { useSettledEffect } from './useScreenSettled';

/** Routes that take no params (only these can be preloaded speculatively). */
type ParamlessRoute = {
  [K in keyof RootStackParamList]: undefined extends RootStackParamList[K]
    ? K
    : never;
}[keyof RootStackParamList];

/**
 * Renders likely next screens in the background while this screen is focused,
 * most likely first.
 *
 * Native-stack only starts a push transition once the new screen has rendered
 * its first frame, so a heavy screen shows up as a delay between tap and
 * animation (most noticeable in debug builds). Preloading moves that render
 * off the tap. It starts only once this screen has stopped moving, one screen
 * per idle moment, so it never competes with a transition or holds up a tap
 * for long; and again on every return, because popping a screen unmounts it.
 */
export function usePreload(...routes: ParamlessRoute[]): void {
  const navigation = useNavigation();
  const key = routes.join('|');

  useSettledEffect(
    useCallback(() => {
      const queue = key.split('|') as ParamlessRoute[];
      let handle: number;
      const scheduleNext = () => {
        handle = requestIdleCallback(() => {
          const route = queue.shift();
          if (route !== undefined) {
            navigation.preload(route);
            scheduleNext();
          }
        });
      };
      scheduleNext();
      return () => cancelIdleCallback(handle);
    }, [navigation, key]),
  );
}
