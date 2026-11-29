import React from 'react';
import ReactTestRenderer, {
  type ReactTestInstance,
  type ReactTestRenderer as Renderer,
} from 'react-test-renderer';

import { App } from '@/app/App';
import { storage } from '@/lib/storage';
import { useSettingsStore } from '@/store/useSettingsStore';

function hasText(renderer: Renderer, text: string) {
  return renderer.root.findAllByProps({ children: text }).length > 0;
}

/** The pressable element exposing `label` (Button puts it on its Pressable). */
function pressable(renderer: Renderer, label: string): ReactTestInstance {
  const [match] = renderer.root.findAll(
    node =>
      node.props.accessibilityLabel === label &&
      typeof node.props.onPress === 'function',
  );
  if (!match) {
    throw new Error(`No pressable labelled "${label}"`);
  }
  return match;
}

async function press(renderer: Renderer, label: string) {
  await ReactTestRenderer.act(async () =>
    pressable(renderer, label).props.onPress(),
  );
}

describe('onboarding flow', () => {
  beforeEach(() => {
    storage.clearAll();
    useSettingsStore.setState({ hasCompletedOnboarding: false });
  });

  it('goes Welcome → Photo access → Gallery and persists completion', async () => {
    let renderer: Renderer | undefined;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(<App />);
    });
    const app = renderer!;

    try {
      expect(hasText(app, 'Clean up your gallery, the smart way')).toBe(true);

      await press(app, 'Get started');
      expect(hasText(app, 'Let Picwise see your photos')).toBe(true);
      // PhotoAccess is preloaded from Welcome; it must still offer "back".
      expect(() => pressable(app, 'Go back')).not.toThrow();

      await press(app, 'Allow photo access');
      expect(hasText(app, 'Your gallery is up next')).toBe(true);

      const persisted = JSON.parse(storage.getString('settings') ?? '{}');
      expect(persisted.state.hasCompletedOnboarding).toBe(true);
    } finally {
      await ReactTestRenderer.act(async () => app.unmount());
    }
  });
});
