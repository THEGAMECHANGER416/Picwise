import React from 'react';

import { Button } from '@/components';
import { formatCount } from '@/lib/format';

/**
 * Opens a batch that isn't full: the scan is stopped, and what it found so
 * far shouldn't have to wait for it.
 */
export function SwipeReadyButton({
  count,
  onPress,
}: {
  count: number;
  onPress: () => void;
}) {
  return count > 0 ? (
    <Button
      label={`Swipe the ${formatCount(count)} ready`}
      variant="secondary"
      size="lg"
      onPress={onPress}
    />
  ) : null;
}
