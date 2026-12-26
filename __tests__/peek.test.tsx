import React from 'react';
import { BackHandler } from 'react-native';
import ReactTestRenderer, {
  type ReactTestRenderer as Renderer,
} from 'react-test-renderer';

import {
  type Peek,
  type PeekGeometry,
  PeekOverlay,
} from '@/features/deck/components/PeekOverlay';
import { coverScale, peekLayout } from '@/features/deck/peekMotion';

const SCREEN = { width: 400, height: 800 };
const FRAME = { x: 20, y: 100, width: 360, height: 480 };

describe('peek motion', () => {
  it('starts exactly on the card and ends as the full screen', () => {
    const cover = coverScale({ width: 1080, height: 2400 }, FRAME, SCREEN);
    const start = peekLayout(0, FRAME, SCREEN, cover);
    expect(start.scaleX * SCREEN.width).toBeCloseTo(FRAME.width);
    expect(start.scaleY * SCREEN.height).toBeCloseTo(FRAME.height);
    expect(start.translateX + SCREEN.width / 2).toBeCloseTo(200);
    expect(start.translateY + SCREEN.height / 2).toBeCloseTo(340);
    expect(peekLayout(1, FRAME, SCREEN, cover)).toEqual({
      translateX: 0,
      translateY: 0,
      scaleX: 1,
      scaleY: 1,
      photoScaleX: 1,
      photoScaleY: 1,
    });
  });

  it('never distorts the photo', () => {
    for (const progress of [0, 0.3, 0.7, 1]) {
      const l = peekLayout(progress, FRAME, SCREEN, 1.4);
      expect(l.scaleX * l.photoScaleX).toBeCloseTo(l.scaleY * l.photoScaleY);
    }
  });

  it('covers the card for tall, wide and unknown photos', () => {
    // Wide: fitted 400x200, must reach the card's 480 height.
    expect(coverScale({ width: 2, height: 1 }, FRAME, SCREEN)).toBeCloseTo(2.4);
    // Tall: fitted 200x800, must reach the card's 360 width.
    expect(coverScale({ width: 1, height: 4 }, FRAME, SCREEN)).toBeCloseTo(1.8);
    expect(coverScale({ width: 0, height: 0 }, FRAME, SCREEN)).toBeCloseTo(0.9);
  });
});

describe('peek overlay', () => {
  const peek: Peek = {
    card: {
      kind: 'photo',
      id: '1',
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
      probability: 1,
      reasons: [],
    },
    frame: FRAME,
    screen: SCREEN,
  };

  const measure = jest.fn((done: (geometry: PeekGeometry | null) => void) =>
    done({ frame: FRAME, screen: SCREEN }),
  );

  async function open(onClosed: () => void): Promise<Renderer> {
    let renderer: Renderer | undefined;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        <PeekOverlay peek={peek} measure={measure} onClosed={onClosed} />,
      );
    });
    return renderer!;
  }

  it('closes with the button', async () => {
    const onClosed = jest.fn();
    const overlay = await open(onClosed);
    expect(onClosed).not.toHaveBeenCalled();
    const [button] = overlay.root.findAll(
      node =>
        node.props.accessibilityLabel === 'Close photo' &&
        typeof node.props.onPress === 'function',
    );
    await ReactTestRenderer.act(async () => button!.props.onPress());
    expect(onClosed).toHaveBeenCalledTimes(1);
    await ReactTestRenderer.act(async () => overlay.unmount());
  });

  it('measures the card again when closing, and closes without it', async () => {
    measure.mockClear();
    measure.mockImplementationOnce(done => done(null));
    const onClosed = jest.fn();
    const overlay = await open(onClosed);
    expect(measure).not.toHaveBeenCalled();
    const [button] = overlay.root.findAll(
      node =>
        node.props.accessibilityLabel === 'Close photo' &&
        typeof node.props.onPress === 'function',
    );
    await ReactTestRenderer.act(async () => button!.props.onPress());
    expect(measure).toHaveBeenCalledTimes(1);
    expect(onClosed).toHaveBeenCalledTimes(1);
    await ReactTestRenderer.act(async () => overlay.unmount());
  });

  it("closes with Android's back instead of leaving the screen", async () => {
    const add = jest.spyOn(BackHandler, 'addEventListener');
    const onClosed = jest.fn();
    const overlay = await open(onClosed);
    const handler = add.mock.calls[add.mock.calls.length - 1]![1];
    let handled: boolean | null | undefined;
    await ReactTestRenderer.act(async () => {
      handled = (handler as () => boolean)();
    });
    expect(handled).toBe(true);
    expect(onClosed).toHaveBeenCalledTimes(1);
    await ReactTestRenderer.act(async () => overlay.unmount());
    add.mockRestore();
  });
});
