import React from 'react';
import ReactTestRenderer from 'react-test-renderer';

import { AppErrorBoundary } from '@/app/errors/boundaries';
import { logger } from '@/lib/logger';

let shouldThrow = true;

function Flaky() {
  if (shouldThrow) {
    throw new Error('kaboom');
  }
  return null;
}

describe('AppErrorBoundary', () => {
  beforeEach(() => {
    shouldThrow = true;
    logger.clear();
    // React logs caught render errors; keep test output clean.
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => jest.restoreAllMocks());

  it('shows the fallback, logs locally, and recovers on retry', async () => {
    let renderer: ReactTestRenderer.ReactTestRenderer | undefined;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        <AppErrorBoundary>
          <Flaky />
        </AppErrorBoundary>,
      );
    });
    const root = renderer!.root;

    expect(
      root.findAllByProps({ children: 'Something went wrong' }),
    ).not.toHaveLength(0);
    expect(logger.entries().at(-1)?.message).toBe('Render error (app)');

    shouldThrow = false;
    const retry = root.findByProps({ accessibilityLabel: 'Try again' });
    await ReactTestRenderer.act(async () => retry.props.onPress());

    expect(
      root.findAllByProps({ children: 'Something went wrong' }),
    ).toHaveLength(0);
    await ReactTestRenderer.act(async () => renderer!.unmount());
  });
});
