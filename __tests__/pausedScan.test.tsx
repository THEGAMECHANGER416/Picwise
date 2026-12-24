import React from 'react';
import ReactTestRenderer, {
  type ReactTestRenderer as Renderer,
} from 'react-test-renderer';

import { PausedState } from '@/features/deck/components/DeckStates';
import { ScanStrip } from '@/features/deck/components/ScanStrip';
import type { PauseReason } from '@/features/scan/scanEngine';

async function render(element: React.ReactElement): Promise<Renderer> {
  let renderer: Renderer | undefined;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(element);
  });
  return renderer!;
}

function buttons(renderer: Renderer, label: string) {
  return renderer.root.findAll(
    node =>
      node.props.accessibilityLabel === label &&
      typeof node.props.onPress === 'function',
  );
}

const CASES: [PauseReason, string][] = [
  ['user', 'Resume'],
  ['power-saving', 'Scan anyway'],
  ['low-battery', 'Scan anyway'],
  ['error', 'Retry'],
];

describe('a paused scan can be continued', () => {
  it.each(CASES)(
    '%s: "%s" on the strip and the card',
    async (reason, label) => {
      const onResume = jest.fn();
      const strip = await render(
        <ScanStrip
          status={{
            phase: 'paused',
            pauseReason: reason,
            current: null,
            focus: '2026-12',
            months: null,
            error: null,
          }}
          onPause={jest.fn()}
          onResume={onResume}
        />,
      );
      const card = await render(
        <PausedState
          month="2026-12"
          started={false}
          reason={reason}
          onResume={onResume}
        />,
      );
      for (const renderer of [strip, card]) {
        onResume.mockClear();
        await ReactTestRenderer.act(async () =>
          buttons(renderer, label)[0]!.props.onPress(),
        );
        expect(onResume).toHaveBeenCalledTimes(1);
        await ReactTestRenderer.act(async () => renderer.unmount());
      }
    },
  );
});
