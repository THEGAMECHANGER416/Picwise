import type { ErrorUtils } from 'react-native';

import { logger } from '@/lib/logger';

type HermesPromiseTracker = {
  enablePromiseRejectionTracker?: (options: {
    allRejections: boolean;
    onUnhandled: (id: number, rejection: unknown) => void;
    onHandled: (id: number) => void;
  }) => void;
};

const runtime = globalThis as typeof globalThis & {
  ErrorUtils?: ErrorUtils;
  HermesInternal?: HermesPromiseTracker;
};

let installed = false;

/**
 * Catches what React error boundaries can't: errors thrown outside render
 * (event handlers, timers, native callbacks) and unhandled promise
 * rejections. Logs locally, then defers to React Native's default handler
 * (red box in dev, crash in release) so behaviour stays standard.
 */
export function installGlobalErrorHandler(): void {
  if (installed) {
    return;
  }
  installed = true;

  const errorUtils = runtime.ErrorUtils;
  if (errorUtils) {
    const defaultHandler = errorUtils.getGlobalHandler();
    errorUtils.setGlobalHandler((error, isFatal) => {
      try {
        logger.error('Uncaught JS error', { error, isFatal });
      } finally {
        // RN's own handling (redbox in dev, crash reporting in release) must
        // run even if logging itself fails.
        defaultHandler(error, isFatal);
      }
    });
  }

  // In dev, LogBox already tracks rejections; don't replace its tracker.
  if (!__DEV__) {
    runtime.HermesInternal?.enablePromiseRejectionTracker?.({
      allRejections: true,
      onUnhandled: (id, rejection) =>
        logger.error('Unhandled promise rejection', { id, rejection }),
      onHandled: () => {},
    });
  }
}
