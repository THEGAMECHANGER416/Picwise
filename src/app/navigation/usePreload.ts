import { useCallback } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';

import type { RootStackParamList } from './types';

/** Routes that take no params (only these can be preloaded speculatively). */
type ParamlessRoute = {
  [K in keyof RootStackParamList]: undefined extends RootStackParamList[K]
    ? K
    : never;
}[keyof RootStackParamList];

/**
 * Renders likely next screens in the background while this screen is focused.
 *
 * Native-stack only starts a push transition once the new screen has rendered
 * its first frame, so a heavy screen shows up as a delay between tap and
 * animation (most noticeable in debug builds). Preloading moves that render
 * off the tap. Scheduled on idle so it never competes with an in-flight
 * transition or touch; re-run on focus because popping a screen unmounts it.
 */
export function usePreload(...routes: ParamlessRoute[]): void {
  const navigation = useNavigation();
  const key = routes.join('|');

  useFocusEffect(
    useCallback(() => {
      const handle = requestIdleCallback(() => {
        for (const route of key.split('|') as ParamlessRoute[]) {
          navigation.preload(route);
        }
      });
      return () => cancelIdleCallback(handle);
    }, [navigation, key]),
  );
}
