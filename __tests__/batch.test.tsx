import React from 'react';
import ReactTestRenderer, {
  type ReactTestRenderer as Renderer,
} from 'react-test-renderer';

import { clutterConfig } from '@/config/clutterConfig';
import { useModelStore } from '@/features/classifier/modelStore';
import {
  type DeckPhase,
  deckPhase,
  pickBatch,
  targetSize,
} from '@/features/deck/batch/batchModel';
import { sanitizeBatch, useBatchStore } from '@/features/deck/batch/batchStore';
import { type Deck, useDeck } from '@/features/deck/batch/useDeck';
import type { Photo } from '@/features/gallery/api/mediaLibrary';
import { useDecisionsStore } from '@/features/scan/decisionsStore';
import { forgetPhotos } from '@/features/scan/forgetPhotos';
import { useScanStatus } from '@/features/scan/scanEngine';
import { ANALYSIS_VERSION } from '@/features/scan/scanRecord';
import {
  resetScanResultsForTests,
  useScanResultsStore,
} from '@/features/scan/scanResultsStore';

const photo = (id: string, sizeBytes = 1000): Photo => ({
  id,
  uri: `content://media/external/images/media/${id}`,
  width: 1,
  height: 1,
  sizeBytes,
  takenAt: Date.now(),
  mimeType: 'image/jpeg',
  bucket: 'WhatsApp Images',
  name: `${id}.jpg`,
});

describe('batch rules', () => {
  it('the first batch is smaller', () => {
    const sizes = { firstSize: 10, size: 20 };
    expect([0, 1, 5].map(n => targetSize(n, sizes))).toEqual([10, 20, 20]);
  });

  it('takes the largest finds', () => {
    const find = (id: string, size: number, probability = 0.9) => ({
      photo: photo(id, size),
      probability,
      reasons: [],
    });
    expect(
      pickBatch(
        [find('s', 1), find('l', 9), find('m', 5, 0.6), find('m2', 5, 0.8)],
        3,
      ).map(picked => picked.photo.id),
    ).toEqual(['l', 'm2', 'm']);
  });

  const BASE = {
    cardsLeft: 0,
    found: 3,
    target: 10,
    modelReady: true,
    scan: 'scanning',
  } as const;
  it.each<[DeckPhase, Partial<Parameters<typeof deckPhase>[0]>]>([
    ['swiping', { cardsLeft: 1, found: 50 }],
    ['swiping', { cardsLeft: 1, modelReady: false }],
    ['ready', { found: 10 }],
    ['ready', { found: 10, scan: 'paused' }],
    ['ready', { found: 10, modelReady: false }],
    ['ready', { found: 1, scan: 'done' }],
    ['all-clear', { found: 0, scan: 'done' }],
    ['all-clear', { found: 0, scan: 'done', modelReady: false }],
    ['paused', { scan: 'paused' }],
    ['needs-model', { modelReady: false, scan: 'waiting-model' }],
    ['collecting', {}],
    ['collecting', { scan: 'idle' }],
  ])('%s: %j', (phase, input) => {
    expect(deckPhase({ ...BASE, ...input })).toBe(phase);
  });

  it('sanitizes what is on disk', () => {
    expect(sanitizeBatch('junk')).toEqual({
      photos: [],
      swiped: [],
      completed: 0,
      previous: null,
    });
    expect(
      sanitizeBatch({
        photos: [photo('1'), { id: 2 }],
        swiped: ['1', 'other', 3],
        completed: 2.5,
        previous: { photos: [photo('0')], swiped: ['0'], leftTo: 'up' },
      }),
    ).toMatchObject({
      photos: [{ id: '1' }],
      swiped: ['1'],
      completed: 2,
      previous: { photos: [{ id: '0' }], swiped: ['0'], leftTo: 'left' },
    });
  });
});

describe('deck', () => {
  let deck: Deck;
  let renderer: Renderer;
  let renders = 0;
  function Probe() {
    deck = useDeck();
    renders += 1;
    return null;
  }

  const act = (run: () => void) => ReactTestRenderer.act(async () => run());
  /** Every card, top first. */
  const stack = () => deck.cards.map(c => c.id);
  /** The photos before the checkpoint. */
  const cards = () => stack().slice(0, stack().indexOf('checkpoint:0'));
  const swipe = (direction: 'left' | 'right') =>
    act(() => {
      deck.swipe(deck.cards[0]!, direction);
    });
  /** The scan finds a photo that is (or isn't) clutter. */
  const scanned = (p: Photo, clutter = true) =>
    useScanResultsStore.getState().put({
      status: 'ok',
      version: ANALYSIS_VERSION,
      photo: p,
      kind: clutter ? 'graphic' : 'camera photo',
      subtypes: clutter ? { meme: 1 } : { people: 1 },
      quality: null,
    });
  async function mount() {
    await act(() => {
      renderer = ReactTestRenderer.create(<Probe />);
    });
  }

  beforeEach(async () => {
    jest.replaceProperty(clutterConfig, 'batch', { firstSize: 2, size: 3 });
    resetScanResultsForTests();
    useBatchStore.getState().reset();
    useDecisionsStore.setState({ kept: new Set(), marked: new Map() });
    useScanStatus.setState({ phase: 'scanning', pauseReason: null });
    useModelStore.setState({
      status: {
        state: 'ready',
        paths: { model: '/m', mmproj: '/p' },
        downloadedBytes: 1,
        totalBytes: 1,
      } as never,
    });
    await mount();
  });
  afterEach(async () => {
    await act(() => renderer.unmount());
    // Also drops the pending write, or its timer outlives the tests.
    resetScanResultsForTests();
    jest.restoreAllMocks();
  });

  it('opens when full, largest first, and then stays as it is', async () => {
    expect(deck.phase).toBe('collecting');
    await act(() => scanned(photo('small', 10)));
    await act(() => scanned(photo('people', 99), false));
    expect(deck).toMatchObject({ phase: 'collecting', found: 1 });
    await act(() => scanned(photo('big', 50)));
    expect(deck.phase).toBe('swiping');
    expect(cards()).toEqual(['big', 'small']);

    // Later finds don't touch it, nor re-render the deck mid-swipe.
    const before = renders;
    await act(() => scanned(photo('huge', 500)));
    expect(cards()).toEqual(['big', 'small']);
    expect(renders).toBe(before);
  });

  it('ends with a checkpoint, then waits until the next batch is full', async () => {
    await act(() => ['a', 'b'].forEach(id => scanned(photo(id, 100))));
    await swipe('left');
    await swipe('right');
    expect(deck.phase).toBe('swiping');
    expect(deck.cards).toEqual([
      {
        kind: 'checkpoint',
        id: 'checkpoint:0',
        marked: { count: 1, bytes: 100 },
      },
    ]);

    await swipe('left'); // the checkpoint: keep going
    expect(deck.phase).toBe('collecting');
    await act(() => ['c', 'd'].forEach(id => scanned(photo(id))));
    expect(deck).toMatchObject({ phase: 'collecting', found: 2 });
    await act(() => scanned(photo('e')));
    expect(deck.phase).toBe('swiping');
  });

  it('undoes swipes in order, also from the checkpoint', async () => {
    await act(() => scanned(photo('a', 2)));
    await act(() => scanned(photo('b', 1)));
    await swipe('left');
    await swipe('right');
    let undone: ReturnType<Deck['undo']> = null;
    await act(() => {
      undone = deck.undo();
    });
    expect(undone).toEqual({ id: 'b', from: 'right' });
    expect(deck.phase).toBe('swiping');
    expect(cards()).toEqual(['b']);
    await act(() => {
      undone = deck.undo();
    });
    expect(undone).toEqual({ id: 'a', from: 'left' });
    expect(cards()).toEqual(['a', 'b']);
    expect(deck.canUndo).toBe(false);
    expect(useDecisionsStore.getState().marked.size).toBe(0);
  });

  it('a photo taken back in Review waits for a later batch', async () => {
    await act(() => scanned(photo('a', 2)));
    await act(() => scanned(photo('b', 1)));
    await swipe('left');
    await act(() => useDecisionsStore.getState().undecide(['a']));
    expect(cards()).toEqual(['b']);
    expect(deck.canUndo).toBe(false);
    await swipe('right');
    await swipe('left'); // the checkpoint: keep going
    expect(deck).toMatchObject({ phase: 'collecting', found: 1 });
  });

  it('drops deleted photos, and an emptied batch makes room', async () => {
    await act(() => ['a', 'b'].forEach(id => scanned(photo(id))));
    await act(() => forgetPhotos(new Set(['a'])));
    expect(cards()).toEqual(['b']);
    await act(() => forgetPhotos(new Set(['b'])));
    expect(deck.phase).toBe('collecting');
    await act(() => ['c', 'd'].forEach(id => scanned(photo(id))));
    expect(deck.phase).toBe('swiping');
  });

  it('offers what it has when the scan stops', async () => {
    await act(() => scanned(photo('a')));
    await act(() =>
      useScanStatus.setState({ phase: 'paused', pauseReason: 'user' }),
    );
    expect(deck).toMatchObject({ phase: 'paused', found: 1 });
    await act(() => deck.openBatch());
    expect(cards()).toEqual(['a']);

    await swipe('right');
    await swipe('left'); // the checkpoint: keep going
    await act(() => useScanStatus.setState({ phase: 'done' }));
    expect(deck.phase).toBe('all-clear');
    await act(() => scanned(photo('last'))); // fewer than a batch: opens
    expect(stack()).toEqual(['last', 'checkpoint:1']);
  });

  it('continues a batch after a restart', async () => {
    await act(() => scanned(photo('a', 2)));
    await act(() => scanned(photo('b', 1)));
    await swipe('left');
    await act(() => renderer.unmount());
    const saved = JSON.parse(JSON.stringify(useBatchStore.getState()));
    useBatchStore.getState().reset();
    useBatchStore.setState(sanitizeBatch(saved));
    await mount();
    expect(cards()).toEqual(['b']);
    expect(deck.canUndo).toBe(true);
  });

  describe('the checkpoint card', () => {
    /** A batch of a and b, swiped; c, d and e wait for the next one. */
    beforeEach(async () => {
      await act(() => ['a', 'b'].forEach(id => scanned(photo(id, 100))));
      await act(() => ['c', 'd', 'e'].forEach(id => scanned(photo(id, 10))));
      await swipe('left');
      await swipe('right');
    });

    it('has the next batch under it, which opens as shown', async () => {
      const [checkpoint, ...next] = stack();
      expect(checkpoint).toBe('checkpoint:0');
      expect(next).toHaveLength(3);
      await swipe('left');
      expect(stack()).toEqual([...next, 'checkpoint:1']);
    });

    it('keeps the cards under it when something larger is found', async () => {
      const before = stack();
      await act(() => scanned(photo('huge', 9_000)));
      expect(stack()).toEqual(before);
      await act(() => forgetPhotos(new Set([before[1]!])));
      expect(stack()).toEqual([before[0], ...before.slice(2), 'huge']);
    });

    it('is out of reach of undo in the middle of the next batch', async () => {
      await swipe('left'); // the checkpoint
      await swipe('left');
      await act(() =>
        forgetPhotos(new Set([...useBatchStore.getState().swiped])),
      );
      const before = stack();
      expect(before).toHaveLength(3); // two photos and their checkpoint
      expect(deck.canUndo).toBe(false);
      await act(() => {
        expect(deck.undo()).toBeNull();
      });
      expect(stack()).toEqual(before);
    });

    it('undo skips a kept photo that is gone', async () => {
      // As the scan does for photos missing from the library: 'b' was kept.
      await act(() => useScanResultsStore.getState().remove(new Set(['b'])));
      let undone: ReturnType<Deck['undo']> = null;
      await act(() => {
        undone = deck.undo();
      });
      expect(undone).toEqual({ id: 'a', from: 'left' });
      expect(useDecisionsStore.getState().kept.has('b')).toBe(true);
    });

    it.each([
      ['left', 'continue'],
      ['right', 'review'],
    ] as const)('%s: %s, and can be undone', async (direction, action) => {
      const before = stack();
      let meant;
      await act(() => {
        meant = deck.swipe(deck.cards[0]!, direction);
      });
      expect(meant).toBe(action);

      // Swipes of the next batch are undone first.
      await swipe('left');
      const undone: ReturnType<Deck['undo']>[] = [];
      await act(() => undone.push(deck.undo()));
      await act(() => undone.push(deck.undo()));
      expect(undone[1]).toEqual({ id: 'checkpoint:0', from: direction });
      expect(stack()).toEqual(before);
      expect(deck.cards[0]).toMatchObject({ marked: { count: 1 } });

      // And on through the batch before it.
      await act(() => undone.push(deck.undo()));
      expect(undone[2]).toEqual({ id: 'b', from: 'right' });
      expect(stack().slice(0, 2)).toEqual(['b', 'checkpoint:0']);
    });

    it('can be undone while the next batch is still filling', async () => {
      await act(() => forgetPhotos(new Set(['c', 'd'])));
      expect(stack()).toEqual(['checkpoint:0']);
      await swipe('left');
      expect(deck).toMatchObject({ phase: 'collecting', canUndo: true });
      await act(() => deck.undo());
      expect(stack()).toEqual(['checkpoint:0']);
    });

    it('can be undone after a restart', async () => {
      await swipe('left');
      const saved = JSON.parse(JSON.stringify(useBatchStore.getState()));
      await act(() => useBatchStore.getState().reset());
      await act(() => useBatchStore.setState(sanitizeBatch(saved)));
      await act(() => deck.undo());
      expect(stack()[0]).toBe('checkpoint:0');
    });

    it('counts everything waiting in Review, not just its own batch', async () => {
      await swipe('left');
      for (let i = 0; i < 3; i++) {
        await swipe('left');
      }
      expect(deck.cards[0]).toMatchObject({
        id: 'checkpoint:1',
        marked: { count: 4, bytes: 130 }, // a (100), then c, d and e
      });
    });

    it('both sides keep going when nothing is marked', async () => {
      await act(() => useDecisionsStore.getState().undecide(['a']));
      let meant;
      await act(() => {
        meant = deck.swipe(deck.cards[0]!, 'right');
      });
      expect(meant).toBe('continue');
    });
  });
});
