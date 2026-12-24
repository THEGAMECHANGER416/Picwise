import React from 'react';
import ReactTestRenderer, {
  type ReactTestRenderer as Renderer,
} from 'react-test-renderer';

import {
  ReviewBar,
  type ReviewBarProps,
} from '@/features/deck/components/ReviewBar';
import type { MarkedPhoto } from '@/features/scan/decisionsStore';

function markedPhotos(count: number): Map<string, MarkedPhoto> {
  return new Map(
    Array.from({ length: count }, (_, i) => {
      const id = String(i);
      const entry: MarkedPhoto = {
        photo: {
          id,
          uri: `content://media/${id}`,
          width: 1,
          height: 1,
          sizeBytes: 1000,
          takenAt: 0,
          mimeType: 'image/jpeg',
          bucket: 'Camera',
          name: `${id}.jpg`,
        },
        month: '2026-12',
        markedAt: i,
      };
      return [id, entry];
    }),
  );
}

async function withBar(
  props: Partial<ReviewBarProps>,
  check: (renderer: Renderer) => void | Promise<void>,
) {
  let renderer: Renderer | undefined;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(
      <ReviewBar
        marked={new Map()}
        bytes={0}
        showHint
        onReview={jest.fn()}
        {...props}
      />,
    );
  });
  try {
    await check(renderer!);
  } finally {
    await ReactTestRenderer.act(async () => renderer!.unmount());
  }
}

const text = (renderer: Renderer) => JSON.stringify(renderer.toJSON());

describe('review tray', () => {
  it('explains swiping left before anything is marked', async () => {
    await withBar({}, bar => {
      expect(text(bar)).toContain('Nothing is deleted until');
    });
    await withBar({ showHint: false }, bar => {
      expect(text(bar)).not.toContain('Nothing is deleted until');
    });
  });

  it('says the photos are not deleted yet and opens Review', async () => {
    const onReview = jest.fn();
    await withBar(
      { marked: markedPhotos(22), bytes: 13_000_000, onReview },
      async bar => {
        expect(text(bar)).toContain('22 to delete');
        expect(text(bar)).toContain('Not deleted yet');
        // The three newest, newest on top.
        const uris = text(bar).match(/content:\/\/media\/\d+/g);
        expect([...new Set(uris)]).toEqual([
          'content://media/19',
          'content://media/20',
          'content://media/21',
        ]);
        const [button] = bar.root.findAll(
          node =>
            String(node.props.accessibilityLabel).startsWith('Review 22') &&
            typeof node.props.onPress === 'function',
        );
        await ReactTestRenderer.act(async () => button!.props.onPress());
        expect(onReview).toHaveBeenCalledTimes(1);
      },
    );
  });

  it('stays out of the way when the screen has its own Review button', async () => {
    await withBar({ marked: markedPhotos(2), hidden: true }, bar => {
      expect(text(bar)).not.toContain('to delete');
    });
  });
});
