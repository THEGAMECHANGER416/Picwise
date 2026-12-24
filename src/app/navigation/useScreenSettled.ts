import { useCallback, useState } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import type { RootStackParamList } from './types';

/** In case the native event never comes (pushes take ~200 ms). */
export const TRANSITION_FALLBACK_MS = 600;

/**
 * Runs `effect` each time this screen is focused and has stopped moving, and
 * its cleanup as soon as another screen covers it. Doesn't re-render anything.
 * `effect` must be stable (useCallback).
 *
 * Focus alone is too early: it changes when a transition starts, and the
 * slide is drawn by the same native UI thread that mounts new views and runs
 * animations. Anything heavy started on focus makes the slide stutter, both
 * when a screen opens and when it is uncovered by going back.
 */
export function useSettledEffect(effect: () => () => void): void {
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  useFocusEffect(
    useCallback(() => {
      let cleanup: (() => void) | null = null;
      const settle = () => {
        clearTimeout(fallback);
        cleanup ??= effect();
      };
      const fallback = setTimeout(settle, TRANSITION_FALLBACK_MS);
      const unsubscribe = navigation.addListener('transitionEnd', event => {
        if (!event.data.closing) {
          settle();
        }
      });
      return () => {
        unsubscribe();
        clearTimeout(fallback);
        cleanup?.();
      };
    }, [navigation, effect]),
  );
}

/** True while this screen is focused and has stopped moving. */
export function useScreenSettled(): boolean {
  const [settled, setSettled] = useState(false);
  useSettledEffect(
    useCallback(() => {
      setSettled(true);
      return () => setSettled(false);
    }, []),
  );
  return settled;
}
