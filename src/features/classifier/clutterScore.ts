import { clutterConfig } from '@/config/clutterConfig';

import { clutterBar } from './clutterBar';
import { describeAge, type PhotoHints } from './photoContext';
import {
  type ImageKind,
  KINDS,
  type PhotoQuality,
  type Subtype,
} from './questions';

/**
 * Rules that turn the model's answers plus the photo's details into the final
 * kind and clutter score. Pure, and every weight is a named constant to tune
 * on real photos.
 *
 * The model only says what it sees (kind, subtype, photo quality). Clutter is
 * scored from that in log-odds: each signal adds evidence for or against, and
 * the strongest ones become the reasons shown to the user.
 */

// ------------------------------------------------------------------ kind

/**
 * How a hint multiplies each kind's probability (then renormalized). Hints
 * mostly rule things out: a "Screenshot_…" file can't be a camera photo, but
 * it can be a screenshot of a meme (graphic) or of a receipt (document).
 */
export const KIND_NUDGES: Record<
  keyof PhotoHints,
  Partial<Record<ImageKind, number>>
> = {
  /** "Screenshot_…" file name or Screenshots album. */
  screenshot: { 'camera photo': 0.25 },
  /**
   * Came from WhatsApp, Telegram, Downloads… Says nothing about the kind:
   * people send each other family photos as much as memes, and any lean here
   * turned photos of people into "posters". It counts as evidence for clutter
   * instead (SHARED_WEIGHT).
   */
  sharedFrom: {},
  /** Camera album or camera-style file name. */
  camera: { 'camera photo': 2, screenshot: 0.25, graphic: 0.5 },
};

export interface KindResult {
  label: ImageKind;
  /** After the metadata nudge; they sum to 1. */
  probabilities: Record<ImageKind, number>;
}

/** The model's kind answer, nudged by the file's details. */
export function pickKind(
  model: Partial<Record<ImageKind, number>>,
  hints: PhotoHints,
): KindResult {
  const total = KINDS.reduce((sum, k) => sum + finite(model[k]), 0);
  // Uniform when the model gave nothing usable; floored so a nudge can still
  // move an answer the model put exactly 0 on.
  const weights = KINDS.map(k =>
    Math.max(EPSILON, total > 0 ? finite(model[k]) / total : 1 / KINDS.length),
  );
  (Object.keys(KIND_NUDGES) as (keyof PhotoHints)[]).forEach(hint => {
    const active =
      hint === 'sharedFrom' ? hints.sharedFrom !== null : hints[hint];
    if (active) {
      KINDS.forEach((k, i) => {
        weights[i]! *= KIND_NUDGES[hint][k] ?? 1;
      });
    }
  });
  const sum = weights.reduce((a, b) => a + b, 0);
  const probabilities = Object.fromEntries(
    KINDS.map((k, i) => [k, weights[i]! / sum]),
  ) as Record<ImageKind, number>;
  const label = KINDS.reduce((best, k) =>
    probabilities[k] > probabilities[best] ? k : best,
  );
  return { label, probabilities };
}

// --------------------------------------------------------------- clutter

/** Weight of the subtype's prior below (in log-odds). */
export const PRIOR_WEIGHT = 1;

/**
 * How likely each subtype is to be clutter, before age and source. The main
 * signal: graphics and screenshots lean clutter, camera photos and documents
 * lean keep.
 */
export const SUBTYPE_PRIORS: { [K in ImageKind]: Record<Subtype<K>, number> } =
  {
    'camera photo': {
      people: 0.1,
      pets: 0.12,
      scenery: 0.2,
      food: 0.35,
      things: 0.35,
    },
    screenshot: {
      chat: 0.65,
      'app screen': 0.75,
      website: 0.75,
      shopping: 0.8,
      map: 0.75,
    },
    graphic: {
      meme: 0.9,
      'social post': 0.85,
      greeting: 0.92,
      quote: 0.85,
      poster: 0.8,
      art: 0.65,
    },
    document: {
      receipt: 0.35,
      ticket: 0.4,
      id: 0.05,
      notes: 0.25,
      page: 0.3,
    },
  };

/**
 * Subtypes whose usefulness fades with time (age adds clutter evidence). No
 * camera photo does: an old one is a memory, whatever it shows.
 */
const TIME_SENSITIVE: { [K in ImageKind]: readonly Subtype<K>[] } = {
  'camera photo': [],
  screenshot: ['chat', 'app screen', 'website', 'shopping', 'map'],
  graphic: ['meme', 'social post', 'greeting', 'quote', 'poster'],
  document: ['receipt', 'ticket', 'page'],
};

/** Age evidence starts after this many days… */
export const AGE_GRACE_DAYS = 90;
/** …at this much, growing by AGE_PER_YEAR, up to AGE_MAX (log-odds). */
export const AGE_START = 0.4;
export const AGE_PER_YEAR = 0.4;
export const AGE_MAX = 1.2;
/**
 * Evidence for clutter when it came through a messaging app or download.
 * Not for camera photos: those are mostly photos from friends and family.
 */
export const SHARED_WEIGHT = 0.5;
/**
 * Evidence for clutter when a camera photo looks badly taken, times the
 * model's probability for it. Counts only when that is its top answer.
 */
export const QUALITY_WEIGHTS: Record<PhotoQuality, number> = {
  clear: 0,
  blurry: 2,
  dark: 1.5,
  accidental: 3,
};

/** Shown as a reason when the subtype drives the score. */
const SUBTYPE_REASONS: { [K in ImageKind]: Record<Subtype<K>, string> } = {
  'camera photo': {
    people: 'Photo of people',
    pets: 'Photo of a pet or animal',
    scenery: 'Photo of a place',
    food: 'Food photo',
    things: 'Photo of an object',
  },
  screenshot: {
    chat: 'Chat screenshot',
    'app screen': 'App screenshot',
    website: 'Website screenshot',
    shopping: 'Shopping screenshot',
    map: 'Map screenshot',
  },
  graphic: {
    meme: 'Meme',
    'social post': 'Social media post',
    greeting: 'Greeting or wishes',
    quote: 'Quote image',
    poster: 'Poster or ad',
    art: 'Wallpaper or art',
  },
  document: {
    receipt: 'Receipt or bill',
    ticket: 'Ticket or booking',
    id: 'ID or certificate',
    notes: 'Notes',
    page: 'Document',
  },
};

const QUALITY_REASONS: Record<PhotoQuality, string> = {
  clear: 'Clear photo',
  blurry: 'Blurry',
  dark: 'Too dark or bright',
  accidental: 'Looks accidental',
};

export interface ClutterInput {
  kind: ImageKind;
  /** The subtype probabilities of `kind`. */
  subtypeProbabilities: Partial<Record<string, number>>;
  /** Camera photos only: how well it was taken. */
  qualityProbabilities?: Partial<Record<PhotoQuality, number>>;
  hints: PhotoHints;
  ageDays: number;
  /** Large photos need less certainty (clutterBar.ts). */
  sizeBytes: number;
}

export interface ClutterResult {
  probability: number;
  /** The verdict: `probability` reached the bar for this photo. */
  isClutter: boolean;
  /** Why, strongest first: the signals that agree with the verdict. */
  reasons: string[];
}

const MAX_REASONS = 3;
/** Evidence weaker than this is not worth a reason. */
const MIN_REASON_WEIGHT = 0.3;
/** Why a photo is suggested that only its size made clutter. */
const SIZE_REASON = 'Large photo';

export function scoreClutter(input: ClutterInput): ClutterResult {
  const { kind, subtypeProbabilities, hints, ageDays } = input;
  const priors = SUBTYPE_PRIORS[kind] as Record<string, number>;
  const timeSensitive = new Set<string>(TIME_SENSITIVE[kind]);
  const subtypes = Object.keys(priors);

  const weights = subtypes.map(s => finite(subtypeProbabilities[s]));
  const total = weights.reduce((a, b) => a + b, 0);
  const p = (i: number) =>
    total > 0 ? weights[i]! / total : 1 / subtypes.length;

  let prior = 0;
  let staleShare = 0;
  let top = 0;
  subtypes.forEach((s, i) => {
    prior += p(i) * priors[s]!;
    if (timeSensitive.has(s)) {
      staleShare += p(i);
    }
    if (p(i) > p(top)) {
      top = i;
    }
  });

  const evidence: { weight: number; reason: string }[] = [
    {
      weight: PRIOR_WEIGHT * logit(prior),
      reason: (SUBTYPE_REASONS[kind] as Record<string, string>)[
        subtypes[top]!
      ]!,
    },
  ];
  const quality = topQuality(input.qualityProbabilities);
  if (quality !== null && quality.label !== 'clear') {
    evidence.push({
      weight: QUALITY_WEIGHTS[quality.label] * quality.probability,
      reason: QUALITY_REASONS[quality.label],
    });
  }
  if (ageDays > AGE_GRACE_DAYS && staleShare > 0) {
    const years = (ageDays - AGE_GRACE_DAYS) / 365;
    evidence.push({
      weight: Math.min(AGE_MAX, AGE_START + AGE_PER_YEAR * years) * staleShare,
      reason: `${describeAge(ageDays)} old`,
    });
  }
  if (hints.sharedFrom !== null && kind !== 'camera photo') {
    evidence.push({
      weight: SHARED_WEIGHT,
      reason: `From ${hints.sharedFrom}`,
    });
  }

  const score = evidence.reduce((sum, e) => sum + e.weight, 0);
  const probability = 1 / (1 + Math.exp(-score));
  const isClutter = probability >= clutterBar(input.sizeBytes, subtypes[top]!);
  // Suggested for its size: the evidence itself leans the other way, so say
  // what it is and that it is large.
  const reasons =
    isClutter && probability < clutterConfig.clutterBar.normal
      ? [evidence[0]!.reason, SIZE_REASON]
      : agreeingReasons(evidence, isClutter);
  return { probability, isClutter, reasons };
}

function agreeingReasons(
  evidence: readonly { weight: number; reason: string }[],
  isClutter: boolean,
): string[] {
  return evidence
    .filter(e => (isClutter ? e.weight : -e.weight) >= MIN_REASON_WEIGHT)
    .sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight))
    .slice(0, MAX_REASONS)
    .map(e => e.reason);
}

/** The most likely quality and its share, or null without an answer. */
export function topQuality(
  probabilities: Partial<Record<PhotoQuality, number>> | undefined,
): { label: PhotoQuality; probability: number } | null {
  if (probabilities === undefined) {
    return null;
  }
  const entries = (Object.keys(QUALITY_WEIGHTS) as PhotoQuality[]).map(
    label => ({ label, value: finite(probabilities[label]) }),
  );
  const total = entries.reduce((sum, e) => sum + e.value, 0);
  if (total <= 0) {
    return null;
  }
  const best = entries.reduce((a, b) => (b.value > a.value ? b : a));
  return { label: best.label, probability: best.value / total };
}

// --------------------------------------------------------------- helpers

/** Keeps log-odds finite: probabilities can be exactly 0 or 1. */
const EPSILON = 0.02;

function logit(p: number): number {
  const q = Math.min(1 - EPSILON, Math.max(EPSILON, finite(p)));
  return Math.log(q / (1 - q));
}

function finite(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : 0;
}
