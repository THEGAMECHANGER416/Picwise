import React from 'react';
import ReactTestRenderer from 'react-test-renderer';

import { App } from '@/app/App';

test('renders the app shell', async () => {
  let renderer: ReactTestRenderer.ReactTestRenderer | undefined;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(<App />);
  });

  try {
    expect(renderer?.root.findByProps({ children: 'picwise' })).toBeTruthy();
  } finally {
    // Always unmount so navigation timers/animations don't keep Jest alive.
    await ReactTestRenderer.act(async () => {
      renderer?.unmount();
    });
  }
});
