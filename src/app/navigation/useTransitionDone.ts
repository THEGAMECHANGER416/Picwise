import { useCallback, useState } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import type { RootStackParamList } from './types';

/** In case the native event never comes (pushes take ~200 ms). */
export const TRANSITION_FALLBACK_MS = 600;

/**
 * False until this screen has finished sliding in, then true for good.
 *
 * The slide is a fixed ~200 ms on the native UI thread, the same thread that
 * draws a new screen for the first time. A heavy first draw (a photo grid)
 * outlasts it, so the screen would pop in after a freeze, without any
 * animation. Render a light placeholder until this is true. Preloading
 * (usePreload) can't help there: a preloaded screen is not drawn yet.
 */
export function useTransitionDone(): boolean {
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [done, setDone] = useState(false);

  // On focus, not mount: a preloaded screen mounts long before it is pushed.
  useFocusEffect(
    useCallback(() => {
      if (done) {
        return;
      }
      const finish = () => setDone(true);
      const unsubscribe = navigation.addListener('transitionEnd', event => {
        if (!event.data.closing) {
          finish();
        }
      });
      const fallback = setTimeout(finish, TRANSITION_FALLBACK_MS);
      return () => {
        unsubscribe();
        clearTimeout(fallback);
      };
    }, [navigation, done]),
  );

  return done;
}
