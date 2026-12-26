import type { Photo } from '@/features/gallery/api/mediaLibrary';

/**
 * What the classifier knows about a photo besides its pixels: the details
 * given to the model as text (`state`), and hints read from the file name and
 * album that the scoring rules use (clutterScore.ts).
 */

export interface PhotoHints {
  /** File name or album says screenshot (e.g. "Screenshot_20240101.png"). */
  screenshot: boolean;
  /** Came through a messaging or social app, or was downloaded. */
  sharedFrom: string | null;
  /** File name or album says this phone's camera (e.g. "PXL_20240101_…"). */
  camera: boolean;
}

/**
 * Given to the model as JSON text, next to the image. A type, not an
 * interface, so it fits llama.rn's index-signature `DecisionContent`.
 */
export type PhotoState = {
  file_name: string;
  album: string;
  taken: string;
  age: string;
};

export interface PhotoContext {
  state: PhotoState;
  hints: PhotoHints;
  /** Days since the photo was taken (0 when the date is in the future). */
  ageDays: number;
  sizeBytes: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

const SCREENSHOT_PATTERN = /screen[_ -]?shot|scrnshot/i;
const WHATSAPP_NAME_PATTERN = /-WA\d+/i;
const CAMERA_NAME_PATTERN = /^(IMG|PXL|DSC|VID)[_-]?\d{8}/i;
const CAMERA_ALBUM_PATTERN = /^(camera|dcim|100andro)$/i;

/** Album (or file-name) pattern → the name shown to the user. */
const SHARED_SOURCES: readonly [RegExp, string][] = [
  [/whatsapp/i, 'WhatsApp'],
  [/telegram/i, 'Telegram'],
  [/messenger/i, 'Messenger'],
  [/instagram/i, 'Instagram'],
  [/facebook/i, 'Facebook'],
  [/snapchat/i, 'Snapchat'],
  [/twitter|^x$/i, 'X'],
  [/download/i, 'Downloads'],
];

function sharedSource(name: string, album: string): string | null {
  for (const [pattern, label] of SHARED_SOURCES) {
    if (pattern.test(album)) {
      return label;
    }
  }
  if (WHATSAPP_NAME_PATTERN.test(name)) {
    return 'WhatsApp';
  }
  if (/^FB_IMG/i.test(name)) {
    return 'Facebook';
  }
  if (/^received_/i.test(name)) {
    return 'Messenger';
  }
  return null;
}

export function readHints(name: string, album: string): PhotoHints {
  const sharedFrom = sharedSource(name, album);
  return {
    screenshot: SCREENSHOT_PATTERN.test(name) || SCREENSHOT_PATTERN.test(album),
    sharedFrom,
    camera:
      sharedFrom === null &&
      (CAMERA_ALBUM_PATTERN.test(album) || CAMERA_NAME_PATTERN.test(name)),
  };
}

function plural(count: number, unit: string): string {
  return `${count} ${unit}${count === 1 ? '' : 's'}`;
}

/** "today", "5 days", "3 months", "2 years". */
export function describeAge(ageDays: number): string {
  if (ageDays < 1) {
    return 'today';
  }
  if (ageDays < 30) {
    return plural(Math.floor(ageDays), 'day');
  }
  if (ageDays < 365) {
    return plural(Math.floor(ageDays / 30), 'month');
  }
  return plural(Math.floor(ageDays / 365), 'year');
}

function isoDate(epochMs: number): string {
  const date = new Date(epochMs);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )}`;
}

export function buildPhotoContext(
  photo: Pick<Photo, 'name' | 'bucket' | 'takenAt' | 'sizeBytes'>,
  now: number,
): PhotoContext {
  const name = photo.name ?? '';
  const album = photo.bucket ?? '';
  const known = Number.isFinite(photo.takenAt) && photo.takenAt > 0;
  const ageDays = known ? Math.max(0, (now - photo.takenAt) / DAY_MS) : 0;
  return {
    state: {
      file_name: name,
      album,
      taken: known ? isoDate(photo.takenAt) : 'unknown',
      age: !known
        ? 'unknown'
        : ageDays < 1
        ? 'taken today'
        : `${describeAge(ageDays)} old`,
    },
    hints: readHints(name, album),
    ageDays,
    sizeBytes: photo.sizeBytes,
  };
}
