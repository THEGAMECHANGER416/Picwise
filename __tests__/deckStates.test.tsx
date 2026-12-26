import React from 'react';
import ReactTestRenderer, {
  type ReactTestRenderer as Renderer,
} from 'react-test-renderer';

import { clutterConfig } from '@/config/clutterConfig';
import { useBatchStore } from '@/features/deck/batch/batchStore';
import { ScanStrip } from '@/features/deck/components/ScanStrip';
import { LiveScanState } from '@/features/deck/components/states/LiveScanState';
import { ModelNeededState } from '@/features/deck/components/states/ModelNeededState';
import { PausedState } from '@/features/deck/components/states/PausedState';
import { type PauseReason, useScanStatus } from '@/features/scan/scanEngine';

async function withRender(
  element: React.ReactElement,
  check: (renderer: Renderer) => void | Promise<void>,
) {
  let renderer: Renderer | undefined;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(element);
  });
  try {
    await check(renderer!);
  } finally {
    await ReactTestRenderer.act(async () => renderer!.unmount());
  }
}

const text = (renderer: Renderer) => JSON.stringify(renderer.toJSON());

async function press(renderer: Renderer, label: string) {
  const [button] = renderer.root.findAll(
    node =>
      node.props.accessibilityLabel === label &&
      typeof node.props.onPress === 'function',
  );
  await ReactTestRenderer.act(async () => button!.props.onPress());
}

beforeEach(() => {
  useBatchStore.getState().reset();
  useScanStatus.setState({ phase: 'scanning', pauseReason: null });
});

const CASES: [PauseReason, string][] = [
  ['user', 'Resume'],
  ['power-saving', 'Scan anyway'],
  ['low-battery', 'Scan anyway'],
  ['enough-ready', 'Scan anyway'],
  ['enough-checked', 'Scan anyway'],
  ['error', 'Retry'],
];

describe('a paused scan', () => {
  it.each(CASES)(
    '%s: "%s" on the strip and the card',
    async (reason, label) => {
      useScanStatus.setState({ phase: 'paused', pauseReason: reason });
      const onResume = jest.fn();
      await withRender(
        <ScanStrip onPause={jest.fn()} onResume={onResume} />,
        strip => press(strip, label),
      );
      await withRender(
        <PausedState
          reason={reason}
          ready={0}
          onResume={onResume}
          onSwipeReady={jest.fn()}
        />,
        async card => {
          await press(card, label);
          expect(text(card)).not.toContain('Swipe the');
        },
      );
      expect(onResume).toHaveBeenCalledTimes(2);
    },
  );

  it('lets the user swipe what is found', async () => {
    const onSwipeReady = jest.fn();
    await withRender(
      <PausedState
        reason="user"
        ready={7}
        onResume={jest.fn()}
        onSwipeReady={onSwipeReady}
      />,
      card => press(card, 'Swipe the 7 ready'),
    );
    expect(onSwipeReady).toHaveBeenCalledTimes(1);
  });
});

describe('a running scan', () => {
  it('shows how full the batch is, and can be paused', async () => {
    const onPause = jest.fn();
    const { firstSize, size } = clutterConfig.batch;
    await withRender(<LiveScanState onPause={onPause} />, async live => {
      expect(text(live)).toContain(`0 of ${firstSize} ready`);
      await press(live, 'Pause');
    });
    await withRender(
      <ScanStrip onPause={onPause} onResume={jest.fn()} />,
      async strip => {
        expect(text(strip)).toContain(`Next batch · 0 of ${size}`);
        await press(strip, 'Pause');
      },
    );
    expect(onPause).toHaveBeenCalledTimes(2);
  });
});

describe('without the AI model', () => {
  it('offers the download and says how much there is to check', async () => {
    const onDownload = jest.fn();
    await withRender(
      <ModelNeededState
        status={null}
        library={{ count: 1815, bytes: 4_200_000_000 }}
        ready={0}
        onDownload={onDownload}
        onSwipeReady={jest.fn()}
      />,
      async state => {
        expect(text(state)).toContain('photos · 4.2 GB ready to check.');
        await press(state, 'Download the AI model');
      },
    );
    expect(onDownload).toHaveBeenCalledTimes(1);
  });
});
