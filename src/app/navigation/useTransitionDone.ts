import { useCallback, useState } from 'react';

import { useSettledEffect } from './useScreenSettled';

/**
 * False until this screen has finished sliding in, then true for good.
 *
 * The slide is a fixed ~200 ms on the native UI thread, the same thread that
 * draws a new screen for the first time. A heavy first draw (a photo grid)
 * outlasts it, so the screen would pop in after a freeze, without any
 * animation. Render something light until this is true. Preloading
 * (usePreload) can't help there: a preloaded screen is not drawn yet.
 */
export function useTransitionDone(): boolean {
  const [done, setDone] = useState(false);
  useSettledEffect(
    useCallback(() => {
      setDone(true);
      return () => undefined;
    }, []),
  );
  return done;
}
