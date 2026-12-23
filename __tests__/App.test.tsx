import React from 'react';
import ReactTestRenderer from 'react-test-renderer';

import { App } from '@/app/App';
import { useSettingsStore } from '@/store/useSettingsStore';

async function renderApp() {
  let renderer: ReactTestRenderer.ReactTestRenderer | undefined;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(<App />);
  });
  if (!renderer) {
    throw new Error('render failed');
  }
  return renderer;
}

async function unmount(renderer: ReactTestRenderer.ReactTestRenderer) {
  // Always unmount so navigation timers/animations don't keep Jest alive.
  await ReactTestRenderer.act(async () => renderer.unmount());
}

function hasText(renderer: ReactTestRenderer.ReactTestRenderer, text: string) {
  return renderer.root.findAllByProps({ children: text }).length > 0;
}

describe('App', () => {
  it('starts with onboarding on first launch', async () => {
    useSettingsStore.setState({ hasCompletedOnboarding: false });
    const renderer = await renderApp();
    try {
      expect(hasText(renderer, 'Clean up your gallery, the smart way')).toBe(
        true,
      );
    } finally {
      await unmount(renderer);
    }
  });

  it('opens the swipe deck for returning users', async () => {
    useSettingsStore.setState({ hasCompletedOnboarding: true });
    const renderer = await renderApp();
    try {
      // The newest month with photos (jest.setup's library has one).
      await ReactTestRenderer.act(async () => {
        for (let i = 0; i < 20; i++) {
          await Promise.resolve();
        }
      });
      expect(hasText(renderer, 'November 2023')).toBe(true);
      expect(hasText(renderer, 'Clean up your gallery, the smart way')).toBe(
        false,
      );
    } finally {
      await unmount(renderer);
    }
  });
});
