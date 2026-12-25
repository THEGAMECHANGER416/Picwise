import React from 'react';

import { Sparkles } from '@/components/icons';

import { useCheckedCount } from '../../batch/useFinds';
import { photoCount } from '../../copy';
import { Panel, PanelIcon } from './Panel';

/** Everything is scanned and swiped. */
export function AllClearState() {
  const checked = useCheckedCount();
  return (
    <Panel
      visual={<PanelIcon icon={Sparkles} tone="success" />}
      title="All clear"
      message={`The AI checked ${photoCount(
        checked,
      )}. Nothing left that looks like clutter. New photos are checked as they arrive.`}
    />
  );
}
