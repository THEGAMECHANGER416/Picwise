import React, { type ReactElement } from 'react';

import { ScreenVisibleProvider } from '@/components';

import { useScreenSettled } from './useScreenSettled';

/** Rests a screen's endless animations while it is covered or moving. */
function ScreenVisibility({ children }: { children: ReactElement }) {
  return (
    <ScreenVisibleProvider value={useScreenSettled()}>
      {children}
    </ScreenVisibleProvider>
  );
}

/** For the navigator's `screenLayout`: wraps every screen. */
export const screenVisibilityLayout = ({
  children,
}: {
  children: ReactElement;
}) => <ScreenVisibility>{children}</ScreenVisibility>;
