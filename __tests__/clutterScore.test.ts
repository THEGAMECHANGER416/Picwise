import { clutterConfig } from '@/config/clutterConfig';
import {
  AGE_MAX,
  pickKind,
  scoreClutter,
} from '@/features/classifier/clutterScore';
import type { PhotoHints } from '@/features/classifier/photoContext';

const CLUTTER_THRESHOLD = clutterConfig.clutterBar.normal;
const SMALL = 200_000;

const NO_HINTS: PhotoHints = {
  screenshot: false,
  sharedFrom: null,
  camera: false,
};

const sum = (probabilities: Record<string, number>) =>
  Object.values(probabilities).reduce((a, b) => a + b, 0);

describe('pickKind', () => {
  it("keeps the model's answer without hints", () => {
    const kind = pickKind(
      { 'camera photo': 0.7, screenshot: 0.2, graphic: 0.1, document: 0 },
      NO_HINTS,
    );
    expect(kind.label).toBe('camera photo');
    expect(kind.probabilities.screenshot).toBeCloseTo(0.2, 1);
    expect(sum(kind.probabilities)).toBeCloseTo(1);
  });

  it('a screenshot file name rules out a camera photo, not a graphic or document', () => {
    const hints = { ...NO_HINTS, screenshot: true };
    expect(
      pickKind({ 'camera photo': 0.55, screenshot: 0.45 }, hints).label,
    ).toBe('screenshot');
    expect(pickKind({ 'camera photo': 0.4, graphic: 0.6 }, hints).label).toBe(
      'graphic',
    );
    expect(
      pickKind({ 'camera photo': 0.4, document: 0.35, screenshot: 0.25 }, hints)
        .label,
    ).toBe('document');
  });

  it('a shared photo stays what the model saw', () => {
    const kind = pickKind(
      { 'camera photo': 0.45, graphic: 0.35, screenshot: 0.2 },
      { ...NO_HINTS, sharedFrom: 'WhatsApp' },
    );
    expect(kind.label).toBe('camera photo');
  });

  it('a camera file name pulls toward camera, but not past a confident model', () => {
    const camera = { ...NO_HINTS, camera: true };
    expect(
      pickKind({ screenshot: 0.6, 'camera photo': 0.4 }, camera).label,
    ).toBe('camera photo');
    expect(
      pickKind({ document: 0.95, 'camera photo': 0.05 }, camera).label,
    ).toBe('document');
  });

  it('survives a degenerate model answer', () => {
    const kind = pickKind({}, NO_HINTS);
    expect(kind.probabilities.screenshot).toBeCloseTo(0.25);
    const sure = pickKind({ screenshot: 1 }, NO_HINTS);
    expect(Number.isFinite(sure.probabilities.graphic)).toBe(true);
    expect(sum(sure.probabilities)).toBeCloseTo(1);
  });
});

describe('scoreClutter', () => {
  it('an old meme from WhatsApp is clutter, with reasons', () => {
    const result = scoreClutter({
      kind: 'graphic',
      subtypeProbabilities: { meme: 0.9, quote: 0.1 },
      hints: { ...NO_HINTS, sharedFrom: 'WhatsApp' },
      ageDays: 800,
      sizeBytes: SMALL,
    });
    expect(result.probability).toBeGreaterThan(0.95);
    expect(result.reasons).toEqual(['Meme', '2 years old', 'From WhatsApp']);
  });

  it('a fresh screenshot already leans clutter', () => {
    const result = scoreClutter({
      kind: 'screenshot',
      subtypeProbabilities: { 'app screen': 1 },
      hints: { ...NO_HINTS, screenshot: true },
      ageDays: 1,
      sizeBytes: SMALL,
    });
    expect(result.probability).toBeGreaterThan(0.7);
    expect(result.reasons).toEqual(['App screenshot']);
  });

  it('an ID is worth keeping however old it is', () => {
    const result = scoreClutter({
      kind: 'document',
      subtypeProbabilities: { id: 1 },
      hints: NO_HINTS,
      ageDays: 3000,
      sizeBytes: SMALL,
    });
    expect(result.probability).toBeLessThan(0.1);
    expect(result.reasons).toEqual(['ID or certificate']);
  });

  it('an old receipt turns into clutter, a new one is kept', () => {
    const receipt = (ageDays: number) =>
      scoreClutter({
        kind: 'document',
        subtypeProbabilities: { receipt: 1 },
        hints: NO_HINTS,
        ageDays,

        sizeBytes: SMALL,
      }).probability;
    expect(receipt(5)).toBeLessThan(CLUTTER_THRESHOLD);
    expect(receipt(1000)).toBeGreaterThan(CLUTTER_THRESHOLD);
  });

  it('a recent photo of people is worth keeping', () => {
    const result = scoreClutter({
      kind: 'camera photo',
      subtypeProbabilities: { people: 0.95, pets: 0.05 },
      qualityProbabilities: { clear: 0.9, blurry: 0.1 },
      hints: { ...NO_HINTS, camera: true },
      ageDays: 10,
      sizeBytes: SMALL,
    });
    expect(result.probability).toBeLessThan(0.2);
    expect(result.reasons).toEqual(['Photo of people']);
  });

  it('an accidental camera shot is clutter', () => {
    const result = scoreClutter({
      kind: 'camera photo',
      subtypeProbabilities: { things: 1 },
      qualityProbabilities: { clear: 0.1, accidental: 0.9 },
      hints: { ...NO_HINTS, camera: true },
      ageDays: 10,
      sizeBytes: SMALL,
    });
    expect(result.probability).toBeGreaterThan(CLUTTER_THRESHOLD);
    expect(result.reasons[0]).toBe('Looks accidental');
  });

  it('age only counts for things that go stale, and is capped', () => {
    const people = (ageDays: number) =>
      scoreClutter({
        kind: 'camera photo',
        subtypeProbabilities: { people: 1 },
        hints: NO_HINTS,
        ageDays,

        sizeBytes: SMALL,
      }).probability;
    expect(people(3000)).toBeCloseTo(people(10));

    const website = (ageDays: number) =>
      scoreClutter({
        kind: 'screenshot',
        subtypeProbabilities: { website: 1 },
        hints: NO_HINTS,
        ageDays,

        sizeBytes: SMALL,
      }).probability;
    expect(website(60)).toBeCloseTo(website(10)); // within the grace period
    expect(website(400)).toBeGreaterThan(website(60));
    const logit = (p: number) => Math.log(p / (1 - p));
    expect(logit(website(10_000)) - logit(website(10))).toBeCloseTo(AGE_MAX);
  });

  it('a clear camera photo is not clutter for being old or shared', () => {
    for (const subtype of ['people', 'pets', 'scenery', 'food', 'things']) {
      const result = scoreClutter({
        kind: 'camera photo',
        subtypeProbabilities: { [subtype]: 1 },
        qualityProbabilities: { clear: 1 },
        hints: { ...NO_HINTS, sharedFrom: 'WhatsApp' },
        ageDays: 3000,
        sizeBytes: SMALL,
      });
      expect(result.isClutter).toBe(false);
    }
  });

  it('gives no reasons that disagree with the verdict', () => {
    const result = scoreClutter({
      kind: 'camera photo',
      subtypeProbabilities: { pets: 1 },
      hints: { ...NO_HINTS, sharedFrom: 'Telegram' },
      ageDays: 0,
      sizeBytes: SMALL,
    });
    expect(result.probability).toBeLessThan(CLUTTER_THRESHOLD);
    expect(result.reasons).toEqual(['Photo of a pet or animal']);
  });

  describe('large photos', () => {
    const shot = (subtype: string, sizeBytes: number) =>
      scoreClutter({
        kind: 'camera photo',
        subtypeProbabilities: { [subtype]: 1 },
        qualityProbabilities: { clear: 1 },
        hints: { ...NO_HINTS, camera: true },
        ageDays: 10,
        sizeBytes,
      });

    it('need less certainty, and say why they are suggested', () => {
      expect(shot('food', SMALL).isClutter).toBe(false);
      const large = shot('food', 12_000_000);
      expect(large.probability).toBe(shot('food', SMALL).probability);
      expect(large.isClutter).toBe(true);
      expect(large.reasons).toEqual(['Food photo', 'Large photo']);
    });

    it('of people, pets or places are still not suggested', () => {
      for (const subtype of ['people', 'pets', 'scenery']) {
        expect(shot(subtype, 25_000_000).isClutter).toBe(false);
      }
    });
  });
});
