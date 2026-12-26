import React from 'react';
import {
  createNavigationContainerRef,
  NavigationContainer,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import ReactTestRenderer, {
  type ReactTestRenderer as Renderer,
} from 'react-test-renderer';

import { screenVisibilityLayout } from '@/app/navigation/ScreenVisibility';
import { usePreload } from '@/app/navigation/usePreload';
import { TRANSITION_FALLBACK_MS } from '@/app/navigation/useScreenSettled';
import { useAmbientMotion } from '@/components';
import type { Photo } from '@/features/gallery/api/mediaLibrary';
import { GalleryScreen } from '@/features/gallery/GalleryScreen';
import { useGalleryStore } from '@/features/gallery/galleryStore';
import { useSelectionStore } from '@/features/gallery/selectionStore';
import * as format from '@/lib/format';

/** How often the list and each photo rendered. */
const mockRenders = { list: 0, photos: 0 };

jest.mock('@/features/gallery/useGallerySync', () => ({
  useGallerySync: () => undefined,
}));
jest.mock('@d11/react-native-fast-image', () => {
  const FastImage = () => {
    mockRenders.photos += 1;
    return null;
  };
  FastImage.resizeMode = {};
  return { __esModule: true, default: FastImage };
});
jest.mock('@shopify/flash-list', () => {
  const { createElement, Fragment } = require('react');
  return {
    FlashList: ({
      data,
      renderItem,
      ListFooterComponent: Footer,
    }: {
      data: { id: string }[];
      renderItem: (info: { item: unknown }) => unknown;
      ListFooterComponent: unknown;
    }) => {
      mockRenders.list += 1;
      return createElement(
        Fragment,
        null,
        data.map(item =>
          createElement(Fragment, { key: item.id }, renderItem({ item })),
        ),
        createElement(Footer),
      );
    },
  };
});

const photo = (id: string): Photo => ({
  id,
  uri: `content://media/external/images/media/${id}`,
  width: 100,
  height: 100,
  sizeBytes: 1000,
  takenAt: 1_770_000_000_000,
  mimeType: 'image/jpeg',
  bucket: 'Camera',
  name: `${id}.jpg`,
});

const act = (run: () => void) => ReactTestRenderer.act(async () => run());
const Stack = createNativeStackNavigator();
let renderer: Renderer;
afterEach(async () => {
  await act(() => renderer.unmount());
  await act(() => useSelectionStore.getState().clear());
  jest.useRealTimers();
});

it('selecting never re-renders the grid or a photo', async () => {
  const photos = ['1', '2', '3'].map(photo);
  useGalleryStore.setState({ photos, status: 'ready' });
  await act(() => {
    renderer = ReactTestRenderer.create(
      <GestureHandlerRootView>
        <NavigationContainer>
          <Stack.Navigator>
            <Stack.Screen name="Gallery" component={GalleryScreen as never} />
          </Stack.Navigator>
        </NavigationContainer>
      </GestureHandlerRootView>,
    );
  });
  const texts = () =>
    renderer.root
      .findAll(node => (node.type as unknown) === 'Text')
      .map(node => [node.props.children].flat().join(''));
  const before = { ...mockRenders };
  expect(before.photos).toBeGreaterThanOrEqual(3);

  const { toggle, setDragging } = useSelectionStore.getState();
  await act(() => setDragging(true));
  await act(() => toggle(photos[0]!));
  await act(() => setDragging(false));
  await act(() => toggle(photos[1]!));
  expect(texts()).toContain('2 selected');
  await act(() => toggle(photos[0]!));
  await act(() => toggle(photos[1]!));
  expect(texts()).not.toContain('0 selected');
  expect(mockRenders).toEqual(before);
});

it('endless animations rest on a covered or moving screen', async () => {
  jest.useFakeTimers();
  const running: Record<string, boolean> = {};
  const probe = (name: string) => () => {
    running[name] = useAmbientMotion();
    return null;
  };
  const Under = probe('under');
  const Over = probe('over');
  const navigation = createNavigationContainerRef<{
    a: undefined;
    b: undefined;
  }>();
  await act(() => {
    renderer = ReactTestRenderer.create(
      <NavigationContainer ref={navigation}>
        <Stack.Navigator screenLayout={screenVisibilityLayout}>
          <Stack.Screen name="a" component={Under} />
          <Stack.Screen name="b" component={Over} />
        </Stack.Navigator>
      </NavigationContainer>,
    );
  });
  const settle = () =>
    act(() => jest.advanceTimersByTime(TRANSITION_FALLBACK_MS));
  expect(running).toEqual({ under: false }); // still appearing
  await settle();
  expect(running).toEqual({ under: true });
  await act(() => navigation.navigate('b'));
  expect(running).toEqual({ under: false, over: false });
  await settle();
  expect(running).toEqual({ under: false, over: true });
  await act(() => navigation.goBack());
  expect(running.under).toBe(false); // the other one is still sliding out
  await settle();
  expect(running.under).toBe(true);
});

it('prepares the next screens one by one, after the transition', async () => {
  jest.useFakeTimers();
  const idle: (() => void)[] = [];
  const original = globalThis.requestIdleCallback;
  globalThis.requestIdleCallback = ((run: () => void) =>
    idle.push(run)) as never;
  try {
    const mounted: string[] = [];
    const NextScreen = ({ route }: { route: { name: string } }) => {
      React.useEffect(() => {
        mounted.push(route.name);
      }, [route.name]);
      return null;
    };
    const Deck = () => {
      usePreload('Gallery', 'Settings');
      return null;
    };
    await act(() => {
      renderer = ReactTestRenderer.create(
        <NavigationContainer>
          <Stack.Navigator>
            <Stack.Screen name="Deck" component={Deck} />
            <Stack.Screen name="Gallery" component={NextScreen} />
            <Stack.Screen name="Settings" component={NextScreen} />
          </Stack.Navigator>
        </NavigationContainer>,
      );
    });
    expect(idle).toHaveLength(0); // still moving
    await act(() => jest.advanceTimersByTime(TRANSITION_FALLBACK_MS));
    await act(() => idle.shift()!());
    expect(mounted).toEqual(['Gallery']);
    await act(() => idle.shift()!());
    expect(mounted).toEqual(['Gallery', 'Settings']);
  } finally {
    globalThis.requestIdleCallback = original;
  }
});

it('opening the prepared gallery does not re-render its photos', async () => {
  jest.useFakeTimers();
  const photos = ['1', '2', '3'].map(photo);
  useGalleryStore.setState({ photos, status: 'ready' });
  const navigation = createNavigationContainerRef<{
    Deck: undefined;
    Gallery: undefined;
  }>();
  await act(() => {
    renderer = ReactTestRenderer.create(
      <GestureHandlerRootView>
        <NavigationContainer ref={navigation}>
          <Stack.Navigator>
            <Stack.Screen name="Deck">{() => null}</Stack.Screen>
            <Stack.Screen name="Gallery" component={GalleryScreen as never} />
          </Stack.Navigator>
        </NavigationContainer>
      </GestureHandlerRootView>,
    );
  });
  await act(() => navigation.preload('Gallery'));
  // Each tile formats its date once per render.
  const tileRenders = jest.spyOn(format, 'formatDate');
  await act(() => navigation.navigate('Gallery'));
  await act(() => jest.advanceTimersByTime(TRANSITION_FALLBACK_MS));
  expect(navigation.getCurrentRoute()?.name).toBe('Gallery');
  expect(tileRenders).not.toHaveBeenCalled();
});
