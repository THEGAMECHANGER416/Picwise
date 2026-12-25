import React from 'react';
import {
  createNavigationContainerRef,
  NavigationContainer,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { FlashList } from '@shopify/flash-list';
import ReactTestRenderer, {
  type ReactTestRenderer as Renderer,
} from 'react-test-renderer';

import type { RootStackParamList } from '@/app/navigation/types';
import { TRANSITION_FALLBACK_MS } from '@/app/navigation/useScreenSettled';
import { useTransitionDone } from '@/app/navigation/useTransitionDone';
import {
  REVEAL_FALLBACK_MS,
  ReviewGrid,
} from '@/features/deck/components/ReviewGrid';
import type { MarkedPhoto } from '@/features/scan/decisionsStore';

// Only whether it is mounted matters; the real one leaves timers running.
jest.mock('@shopify/flash-list', () => ({ FlashList: () => null }));

const ENTRY: MarkedPhoto = {
  photo: {
    id: '1',
    uri: 'content://media/1',
    width: 1,
    height: 1,
    sizeBytes: 1,
    takenAt: 0,
    mimeType: 'image/jpeg',
    bucket: 'Camera',
    name: '1.jpg',
  },
  markedAt: 0,
};

async function render(element: React.ReactElement): Promise<Renderer> {
  let renderer: Renderer | undefined;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(element);
  });
  return renderer!;
}

describe('review grid', () => {
  it('mounts the photos only once the screen has slid in', async () => {
    const grid = (ready: boolean) => (
      <ReviewGrid marked={[ENTRY]} ready={ready} onPressPhoto={jest.fn()} />
    );
    const renderer = await render(grid(false));
    expect(renderer.root.findAllByType(FlashList)).toHaveLength(0);
    await ReactTestRenderer.act(async () => renderer.update(grid(true)));
    expect(renderer.root.findAllByType(FlashList)).toHaveLength(1);
    await ReactTestRenderer.act(async () => renderer.unmount());
  });
});

describe('review grid touches', () => {
  /** Whether the view around the list lets taps through to the photos. */
  const touchable = (renderer: Renderer) => {
    let node = renderer.root.findByType(FlashList).parent;
    while (node && node.props.pointerEvents === undefined) {
      node = node.parent;
    }
    return node?.props.pointerEvents === 'auto';
  };

  it('ignores taps until the photos show, even if the list never loads', async () => {
    const renderer = await render(
      <ReviewGrid marked={[ENTRY]} ready onPressPhoto={jest.fn()} />,
    );
    expect(touchable(renderer)).toBe(false);
    // The stubbed list never calls onLoad: only the fallback can reveal it.
    await ReactTestRenderer.act(async () => {
      await new Promise<void>(resolve =>
        setTimeout(resolve, REVEAL_FALLBACK_MS + 200),
      );
    });
    expect(touchable(renderer)).toBe(true);
    await ReactTestRenderer.act(async () => renderer.unmount());
  });
});

describe('useTransitionDone', () => {
  it('stays false while preloaded, and settles after the push', async () => {
    const seen: boolean[] = [];
    const Home = () => null;
    const Review = () => {
      seen.push(useTransitionDone());
      return null;
    };
    const Stack = createNativeStackNavigator<RootStackParamList>();
    const ref = createNavigationContainerRef<RootStackParamList>();
    const renderer = await render(
      <NavigationContainer ref={ref}>
        <Stack.Navigator>
          <Stack.Screen name="Deck" component={Home} />
          <Stack.Screen name="Review" component={Review} />
        </Stack.Navigator>
      </NavigationContainer>,
    );
    const wait = () =>
      ReactTestRenderer.act(async () => {
        await new Promise<void>(resolve =>
          setTimeout(resolve, TRANSITION_FALLBACK_MS + 50),
        );
      });

    await ReactTestRenderer.act(async () => ref.preload('Review'));
    await wait();
    expect(seen.length).toBeGreaterThan(0);
    expect(seen).not.toContain(true);

    await ReactTestRenderer.act(async () => ref.navigate('Review'));
    expect(seen).not.toContain(true);
    await wait(); // no native event in Jest: the fallback
    expect(seen[seen.length - 1]).toBe(true);
    await ReactTestRenderer.act(async () => renderer.unmount());
  });
});
