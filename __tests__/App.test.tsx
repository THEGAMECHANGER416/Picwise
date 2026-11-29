import React from 'react';
import ReactTestRenderer from 'react-test-renderer';

import { App } from '@/app/App';

test('renders the Home screen', async () => {
  let renderer: ReactTestRenderer.ReactTestRenderer | undefined;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(<App />);
  });

  expect(renderer?.root.findByProps({ children: 'Picwise' })).toBeTruthy();

  // Unmount so navigation timers/listeners don't keep the Jest worker alive.
  await ReactTestRenderer.act(async () => {
    renderer?.unmount();
  });
});
