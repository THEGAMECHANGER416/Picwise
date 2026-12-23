import { CLUTTER_THRESHOLD } from '@/features/classifier/clutterScore';
import {
  type DeckCard,
  pendingClutter,
  stableOrder,
} from '@/features/deck/deckModel';
import type { Photo } from '@/features/gallery/api/mediaLibrary';
import {
  sanitizeDecisions,
  useDecisionsStore,
} from '@/features/scan/decisionsStore';
import { forgetPhotos } from '@/features/scan/forgetPhotos';
import { monthKeyOf } from '@/features/scan/months';
import {
  ANALYSIS_VERSION,
  type AnalyzedRecord,
  isClutter,
  isSettled,
  MAX_ATTEMPTS,
  sanitizeRecord,
  scoreRecord,
} from '@/features/scan/scanRecord';
import {
  flushScanResults,
  loadAll,
  resetScanResultsForTests,
  useScanResultsStore,
} from '@/features/scan/scanResultsStore';

const TAKEN = new Date(2026, 2, 10).getTime();
const NOW = new Date(2026, 3, 1).getTime();
const MONTH = monthKeyOf(TAKEN);

const photo = (id: string, extra: Partial<Photo> = {}): Photo => ({
  id,
  uri: `content://media/external/images/media/${id}`,
  width: 1080,
  height: 2400,
  sizeBytes: 300_000,
  takenAt: TAKEN,
  mimeType: 'image/jpeg',
  bucket: 'Camera',
  name: `IMG_${id}.jpg`,
  ...extra,
});

/** A meme from WhatsApp: clearly clutter. */
const meme = (id: string): AnalyzedRecord => ({
  status: 'ok',
  version: ANALYSIS_VERSION,
  photo: photo(id, { bucket: 'WhatsApp Images' }),
  kind: 'graphic',
  subtypes: { meme: 0.9, quote: 0.1 },
  quality: null,
});

/** A clear photo of people: clearly a keeper. */
const portrait = (id: string): AnalyzedRecord => ({
  status: 'ok',
  version: ANALYSIS_VERSION,
  photo: photo(id),
  kind: 'camera photo',
  subtypes: { people: 0.95, scenery: 0.05 },
  quality: { clear: 0.9, blurry: 0.1 },
});

describe('scan records', () => {
  it('scores clutter from the stored answers', () => {
    const memeScore = scoreRecord(meme('1'), NOW);
    expect(memeScore!.probability).toBeGreaterThan(CLUTTER_THRESHOLD);
    expect(memeScore!.reasons).toContain('Meme');
    expect(isClutter(memeScore)).toBe(true);
    expect(isClutter(scoreRecord(portrait('2'), NOW))).toBe(false);
  });

  it('settles a photo when analyzed, or after too many failures', () => {
    expect(isSettled(undefined)).toBe(false);
    expect(isSettled(meme('1'))).toBe(true);
    expect(isSettled({ ...meme('1'), version: ANALYSIS_VERSION - 1 })).toBe(
      false,
    );
    const failed = {
      status: 'failed' as const,
      version: ANALYSIS_VERSION,
      photo: photo('3'),
      attempts: 1,
    };
    expect(isSettled(failed)).toBe(false);
    expect(isSettled({ ...failed, attempts: MAX_ATTEMPTS })).toBe(true);
  });

  it('sanitizes what is on disk', () => {
    expect(sanitizeRecord(meme('1'))).toEqual(meme('1'));
    expect(sanitizeRecord(null)).toBeNull();
    expect(sanitizeRecord({ ...meme('1'), kind: 'video' })).toBeNull();
    expect(sanitizeRecord({ ...meme('1'), photo: { id: 1 } })).toBeNull();
    expect(sanitizeRecord({ ...meme('1'), status: 'maybe' })).toBeNull();
    // Unknown subtypes are dropped, probabilities clamped.
    expect(
      sanitizeRecord({ ...meme('1'), subtypes: { meme: 3, cats: 1 } }),
    ).toEqual({ ...meme('1'), subtypes: { meme: 1 } });
  });
});

describe('scan results store', () => {
  beforeEach(() => resetScanResultsForTests());

  it('persists per month and loads it back', () => {
    useScanResultsStore.getState().put(meme('1'));
    useScanResultsStore.getState().put(portrait('2'));
    flushScanResults();
    expect(Object.keys(loadAll()[MONTH] ?? {})).toEqual(['1', '2']);
  });

  it('counts failed attempts', () => {
    const p = photo('9');
    useScanResultsStore.getState().fail(p);
    useScanResultsStore.getState().fail(p);
    const record = useScanResultsStore.getState().byMonth[MONTH]?.['9'];
    expect(record).toMatchObject({ status: 'failed', attempts: 2 });
  });

  it('forgets photos no longer in their month', () => {
    useScanResultsStore.getState().put(meme('1'));
    useScanResultsStore.getState().put(meme('2'));
    useScanResultsStore.getState().retain(MONTH, new Set(['2']));
    expect(
      Object.keys(useScanResultsStore.getState().byMonth[MONTH] ?? {}),
    ).toEqual(['2']);
  });

  it('forgets deleted photos in any month, with their marks', () => {
    const april = { ...meme('3'), photo: photo('3', { takenAt: NOW }) };
    useScanResultsStore.getState().put(meme('1'));
    useScanResultsStore.getState().put(meme('2'));
    useScanResultsStore.getState().put(april);
    useDecisionsStore.getState().decide(photo('1'), MONTH, 'delete');

    forgetPhotos(new Set(['1', '3']));

    const { byMonth } = useScanResultsStore.getState();
    expect(Object.keys(byMonth[MONTH] ?? {})).toEqual(['2']);
    expect(Object.keys(byMonth[monthKeyOf(NOW)] ?? {})).toEqual([]);
    expect(useDecisionsStore.getState().marked.size).toBe(0);
    // Persisted too.
    flushScanResults();
    expect(Object.keys(loadAll()[MONTH] ?? {})).toEqual(['2']);
  });
});

describe('decisions', () => {
  beforeEach(() =>
    useDecisionsStore.setState({
      kept: new Set(),
      marked: new Map(),
      history: [],
    }),
  );
  const state = () => useDecisionsStore.getState();

  it('keeps and marks, and undoes the latest of a month', () => {
    state().decide(photo('1'), MONTH, 'delete');
    state().decide(photo('2'), MONTH, 'keep');
    state().decide(photo('3'), '2026-02', 'delete');
    expect([...state().marked.keys()]).toEqual(['1', '3']);
    expect(state().kept.has('2')).toBe(true);

    expect(state().undo(MONTH)).toMatchObject({ id: '2', decision: 'keep' });
    expect(state().kept.has('2')).toBe(false);
    expect(state().undo(MONTH)).toMatchObject({ id: '1', decision: 'delete' });
    expect(state().marked.has('1')).toBe(false);
    expect(state().undo(MONTH)).toBeNull();
    // Other months untouched.
    expect(state().marked.has('3')).toBe(true);
  });

  it('unmarking removes the swipe from undo history', () => {
    state().decide(photo('1'), MONTH, 'delete');
    state().unmark('1');
    expect(state().marked.size).toBe(0);
    expect(state().undo(MONTH)).toBeNull();
  });

  it('forgets deleted photos everywhere', () => {
    state().decide(photo('1'), MONTH, 'delete');
    state().decide(photo('2'), MONTH, 'keep');
    state().forget(new Set(['1', '2']));
    expect(state().marked.size).toBe(0);
    expect(state().kept.size).toBe(0);
    expect(state().history).toEqual([]);
  });

  it('sanitizes what is on disk', () => {
    const { kept, marked } = sanitizeDecisions({
      kept: ['1', 2, null],
      marked: [
        { photo: photo('3'), month: MONTH, markedAt: 5 },
        { photo: photo('4'), month: 'soon', markedAt: 5 },
        { photo: { id: '5' }, month: MONTH },
        'junk',
      ],
    });
    expect([...kept]).toEqual(['1']);
    expect([...marked.keys()]).toEqual(['3']);
    expect(sanitizeDecisions('garbage').kept.size).toBe(0);
  });
});

describe('deck order', () => {
  const cards = (records: AnalyzedRecord[], decided: Set<string> = new Set()) =>
    pendingClutter(
      Object.fromEntries(records.map(r => [r.photo.id, r])),
      id => decided.has(id),
      NOW,
    );

  it('holds only undecided clutter', () => {
    const pending = cards(
      [meme('1'), portrait('2'), meme('3')],
      new Set(['3']),
    );
    expect([...pending.keys()]).toEqual(['1']);
  });

  it('keeps the existing order and appends new finds', () => {
    const byScore = (ids: [string, number][]) =>
      new Map<string, DeckCard>(
        ids.map(([id, probability]) => [
          id,
          { photo: photo(id), probability, reasons: [] },
        ]),
      );
    const first = stableOrder(
      [],
      byScore([
        ['a', 0.6],
        ['b', 0.9],
      ]),
    );
    expect(first).toEqual(['b', 'a']); // strongest first
    // 'c' scores higher but arrives later: it goes to the end.
    const second = stableOrder(
      first,
      byScore([
        ['a', 0.6],
        ['b', 0.9],
        ['c', 0.99],
      ]),
    );
    expect(second).toEqual(['b', 'a', 'c']);
    // 'b' swiped away: the rest keep their places.
    expect(
      stableOrder(
        second,
        byScore([
          ['a', 0.6],
          ['c', 0.99],
        ]),
      ),
    ).toEqual(['a', 'c']);
  });
});
