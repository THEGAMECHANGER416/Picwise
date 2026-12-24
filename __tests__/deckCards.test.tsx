import React from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import ReactTestRenderer, {
  type ReactTestRenderer as Renderer,
} from 'react-test-renderer';

import {
  checkpointCard,
  type DeckCard,
  photoCard,
} from '@/features/deck/cards/deckCard';
import {
  PHOTO_SIDES,
  type SwipeSides,
  swipeSides,
} from '@/features/deck/cards/swipeSides';
import { CardStack } from '@/features/deck/components/CardStack';
import { DeckActionBar } from '@/features/deck/components/DeckActionBar';
import type { SwipeValues } from '@/features/deck/swipeMotion';

const PHOTO = photoCard({
  photo: {
    id: '1',
    uri: 'content://media/1',
    width: 1,
    height: 1,
    sizeBytes: 14_000_000,
    takenAt: 0,
    mimeType: 'image/jpeg',
    bucket: 'Camera',
    name: '1.jpg',
  },
  probability: 1,
  reasons: ['Meme'],
});
const CHECKPOINT = checkpointCard(0, { count: 20, bytes: 128_000_000 });
const NOTHING_MARKED = checkpointCard(1, { count: 0, bytes: 0 });

const VALUES = {
  glow: { value: 0 },
  tones: { value: { left: 'danger', right: 'success' } },
} as unknown as SwipeValues;

let renderer: Renderer;
async function render(element: React.ReactElement) {
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(element);
  });
}
afterEach(() => ReactTestRenderer.act(async () => renderer.unmount()));

const stack = (cards: readonly DeckCard[]) => (
  <GestureHandlerRootView>
    <CardStack
      cards={cards}
      width={300}
      height={400}
      values={VALUES}
      entering={null}
      onSwiped={jest.fn()}
      onPeek={jest.fn()}
    />
  </GestureHandlerRootView>
);
const text = () => JSON.stringify(renderer.toJSON());
/** The host view of the card on top, as screen readers get it. */
const topCard = () =>
  renderer.root.findAll(
    node =>
      typeof node.type === 'string' &&
      node.props.accessible === true &&
      node.props.accessibilityActions !== undefined,
  )[0]!.props;

describe('cards in the stack', () => {
  it('shows different kinds together, the first on top', async () => {
    await render(stack([PHOTO, CHECKPOINT]));
    expect(text()).toContain('14 MB');
    expect(text()).toContain('20 photos to review · 128 MB');
    expect(topCard().accessibilityLabel).toMatch(/^Meme\. 14 MB/);
  });

  it('the checkpoint says what each side does', async () => {
    await render(stack([CHECKPOINT]));
    expect(text()).toContain('Nothing is deleted until you review them.');
    expect(topCard().accessibilityHint).toBe(
      'Swipe left to keep going, right to review.',
    );
    expect(topCard().accessibilityActions).toEqual([
      { name: 'left', label: 'Keep going' },
      { name: 'right', label: 'Review' },
    ]);
  });

  it('the checkpoint only offers to go on when nothing is marked', async () => {
    await render(stack([NOTHING_MARKED]));
    expect(topCard().accessibilityActions).toEqual([
      { name: 'left', label: 'Keep going' },
    ]);
  });
});

describe('the buttons', () => {
  it.each<[string, SwipeSides, string, string]>([
    ['a photo', PHOTO_SIDES, 'Mark for deletion', 'Keep'],
    ['the checkpoint', swipeSides(CHECKPOINT), 'Keep going', 'Review'],
  ])('swipe %s', async (_name, sides, left, right) => {
    const onSwipe = jest.fn();
    await render(
      <DeckActionBar
        values={VALUES}
        sides={sides}
        canUndo={false}
        disabled={false}
        onSwipe={onSwipe}
        onUndo={jest.fn()}
      />,
    );
    for (const label of [left, right]) {
      const [button] = renderer.root.findAll(
        node =>
          node.props.accessibilityLabel === label &&
          typeof node.props.onPress === 'function',
      );
      await ReactTestRenderer.act(async () => button!.props.onPress());
    }
    expect(onSwipe.mock.calls).toEqual([['left'], ['right']]);
  });
});
