import React, {
  type ComponentType,
  type ErrorInfo,
  type ReactNode,
} from 'react';
import { ErrorBoundary, type FallbackProps } from 'react-error-boundary';

import { logger } from '@/lib/logger';

import { ErrorFallback } from './ErrorFallback';

function reporter(scope: string) {
  return (error: unknown, info: ErrorInfo) =>
    logger.error(`Render error (${scope})`, {
      error,
      componentStack: info.componentStack,
    });
}

/** Module-level (stable identity): React never remounts the fallback needlessly. */
function ScreenFallback({ error, resetErrorBoundary }: FallbackProps) {
  return (
    <ErrorFallback error={error} onRetry={resetErrorBoundary} layout="screen" />
  );
}

const reportAppError = reporter('app');

/**
 * Last line of defence around the whole app (incl. the navigator). "Try again"
 * remounts everything below it, i.e. a soft restart to the initial route.
 */
export function AppErrorBoundary({ children }: { children: ReactNode }) {
  return (
    <ErrorBoundary FallbackComponent={ScreenFallback} onError={reportAppError}>
      {children}
    </ErrorBoundary>
  );
}

/**
 * Wraps a single screen so a crash stays contained: Android back still works
 * and the rest of the app is unaffected. Apply once at module scope.
 */
export function withScreenErrorBoundary<P extends object>(
  Screen: ComponentType<P>,
): ComponentType<P> {
  // `||`, not `??`: anonymous components have an empty-string name.
  const name = Screen.displayName || Screen.name || 'Screen';
  const reportScreenError = reporter(name);

  function ScreenWithBoundary(props: P) {
    return (
      <ErrorBoundary
        FallbackComponent={ScreenFallback}
        onError={reportScreenError}
      >
        <Screen {...props} />
      </ErrorBoundary>
    );
  }
  ScreenWithBoundary.displayName = `withScreenErrorBoundary(${name})`;
  return ScreenWithBoundary;
}
