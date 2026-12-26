import { clutterConfig } from '@/config/clutterConfig';
import type { Photo } from '@/features/gallery/api/mediaLibrary';
import {
  sanitizeDecisions,
  useDecisionsStore,
} from '@/features/scan/decisionsStore';
import { checkedCount, pendingFinds } from '@/features/scan/finds';
import { forgetPhotos } from '@/features/scan/forgetPhotos';
import { monthKeyOf } from '@/features/scan/months';
import {
  ANALYSIS_VERSION,
  type AnalyzedRecord,
  isClutter,
  isSettled,
  sanitizeRecord,
  scoreRecord,
} from '@/features/scan/scanRecord';
import {
  flushScanResults,
  loadAll,
  resetScanResultsForTests,
  useScanResultsStore,
} from '@/features/scan/scanResultsStore';

const MAX_ATTEMPTS = clutterConfig.scan.maxAttemptsPerPhoto;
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
    expect(memeScore!.probability).toBeGreaterThan(0.5);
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

  it('forgets photos that are gone or moved to another date', () => {
    useScanResultsStore.getState().put(meme('1'));
    useScanResultsStore.getState().put(meme('2'));
    useScanResultsStore.getState().put(meme('3'));
    const untouched = useScanResultsStore.getState().byMonth;
    const all = [photo('1'), photo('2'), photo('3')];
    useScanResultsStore.getState().retain(all);
    expect(useScanResultsStore.getState().byMonth).toBe(untouched);
    useScanResultsStore
      .getState()
      .retain([photo('2'), photo('3', { takenAt: NOW })]);
    expect(
      Object.keys(useScanResultsStore.getState().byMonth[MONTH] ?? {}),
    ).toEqual(['2']);
  });

  it('forgets deleted photos in any month, with their marks', () => {
    const april = { ...meme('3'), photo: photo('3', { takenAt: NOW }) };
    useScanResultsStore.getState().put(meme('1'));
    useScanResultsStore.getState().put(meme('2'));
    useScanResultsStore.getState().put(april);
    useDecisionsStore.getState().decide(photo('1'), 'delete');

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
    }),
  );
  const state = () => useDecisionsStore.getState();

  it('keeps and marks, and takes a decision back', () => {
    state().decide(photo('1'), 'delete');
    state().decide(photo('2'), 'keep');
    expect([...state().marked.keys()]).toEqual(['1']);
    expect([...state().kept]).toEqual(['2']);
    state().decide(photo('2'), 'delete'); // the latest decision counts
    expect(state().kept.size).toBe(0);
    state().undecide(['1', '2', 'unknown']);
    expect(state().marked.size).toBe(0);
  });

  it('forgets deleted photos everywhere', () => {
    state().decide(photo('1'), 'delete');
    state().decide(photo('2'), 'keep');
    state().forget(new Set(['1', '2']));
    expect(state().marked.size).toBe(0);
    expect(state().kept.size).toBe(0);
  });

  it('sanitizes what is on disk', () => {
    const { kept, marked } = sanitizeDecisions({
      kept: ['1', 2, null],
      marked: [
        { photo: photo('3'), month: MONTH, markedAt: 5 },
        { photo: photo('4'), markedAt: 6 },
        { photo: { id: '5' } },
        'junk',
      ],
    });
    expect([...kept]).toEqual(['1']);
    // Version 1 also stored the month.
    expect([...marked.values()]).toEqual([
      { photo: photo('3'), markedAt: 5 },
      { photo: photo('4'), markedAt: 6 },
    ]);
    expect(sanitizeDecisions('garbage').kept.size).toBe(0);
  });
});

describe('finds', () => {
  const NOTHING = { kept: new Set<string>(), marked: new Map() };
  const group = (...records: AnalyzedRecord[]) =>
    Object.fromEntries(records.map(r => [r.photo.id, r]));

  it('are the undecided clutter of the whole library', () => {
    const results = {
      '2026-02': group(meme('1'), portrait('2')),
      '2026-03': group(meme('3'), meme('4'), meme('5')),
    };
    expect(checkedCount(results, NOW)).toBe(5);
    const { photos, bytes } = pendingFinds(
      results,
      { kept: new Set(['3']), marked: new Map([['4', {}]]) },
      NOW,
    );
    expect(photos.map(f => f.photo.id)).toEqual(['1', '5']);
    expect(bytes).toBe(2 * photo('1').sizeBytes);
  });

  it('stay the same objects until something changes', () => {
    const results = { '2026-03': group(meme('1')) };
    const first = pendingFinds(results, NOTHING, NOW);
    expect(pendingFinds(results, NOTHING, NOW)).toBe(first);
    const more = { ...results, '2026-02': group(meme('2')) };
    const second = pendingFinds(more, NOTHING, NOW);
    expect(second.photos).toHaveLength(2);
    expect(second.photos[0]).toBe(first.photos[0]);
  });
});
