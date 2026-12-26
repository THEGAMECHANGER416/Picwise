import type { DecisionQuestions } from 'llama.rn';

/**
 * What the model is asked about every photo, in two stages:
 *   1. CONTENT_QUESTION: what it shows. One option per kind of camera photo
 *      (people, food…), and one each for graphics, screenshots and documents.
 *   2. DETAIL_QUESTIONS[kind]: which graphic, screenshot or document it is,
 *      or how well a camera photo was taken.
 * Typed `as const` so `decide()` infers the exact answer shape.
 *
 * The model is never asked "is this clutter?": that is a judgement about the
 * user, which a 600M model reads poorly from pixels. It is asked only what it
 * sees, and clutter is scored from that plus the photo's details
 * (clutterScore.ts).
 *
 * Prompting notes (d1-omni-600M):
 * - It scores each option's description against the image, so the
 *   descriptions are what it matches: concrete, visual, positive (no "not X").
 *   choice / noul / score are all read that way; choice with named options is
 *   the most direct, so every question here is one.
 * - Name what is in the picture, not how it was made. With one option for all
 *   camera photos ("a photo of the real world taken with a camera"), 3 in 10
 *   photos of people came out as graphics or screenshots; with "a person or a
 *   group of people" next to food, places and so on, almost none did.
 * - Each question is its own pass over the image: 2 passes a photo.
 * - The model sees the image only, not the file name or album: with them it
 *   matched words like "Screenshot_…" instead of looking. The details nudge
 *   the answers afterwards (clutterScore.ts).
 * - No catch-all options ("other"): they fit everything about as well as the
 *   right answer, and won.
 * - Criteria are kept short: image + one question must fit in one batch
 *   (TEXT_TOKENS in classifier.ts).
 */
const CAMERA_PHOTO_CONTENT = {
  people: 'A photo of a person or a group of people',
  pets: 'A photo of a pet or other animal',
  scenery: 'A photo of a room, building, street, landscape or sky',
  food: 'A photo of food or drinks',
  things: 'A photo of a vehicle, furniture, a gadget or a household item',
} as const;

export const CONTENT_QUESTION = {
  content: {
    type: 'choice',
    instructions: 'What does this image show?',
    criteria: {
      ...CAMERA_PHOTO_CONTENT,
      graphic:
        'A meme, social media post, greeting, quote, poster or edited picture with text on it',
      screenshot:
        'A screenshot of an app, chat, website or map, with buttons, menus or a status bar',
      document:
        'A receipt, bill, ticket, ID card, form, page or notes: mostly text',
    },
  },
} as const satisfies DecisionQuestions;

/** An answer to CONTENT_QUESTION. */
export type Content = keyof (typeof CONTENT_QUESTION)['content']['criteria'];

type CameraContent = keyof typeof CAMERA_PHOTO_CONTENT;

export type ImageKind = 'camera photo' | Exclude<Content, CameraContent>;

/*
 * No "other" option: the model scores every option against the image, and a
 * catch-all like "anything else on a screen" fits every screenshot about as
 * well as the right answer, so it won almost every time.
 */
export const DETAIL_QUESTIONS = {
  'camera photo': {
    quality: {
      type: 'choice',
      instructions: 'How well was this photo taken?',
      criteria: {
        clear: 'A clear photo, taken on purpose',
        blurry: 'Blurry or shaky',
        dark: 'Too dark or too bright to see much',
        accidental:
          'Taken by accident: inside a pocket, the floor, the ceiling or a finger over the lens',
      },
    },
  },
  screenshot: {
    subtype: {
      type: 'choice',
      instructions: 'What app or page is on this screen?',
      criteria: {
        chat: 'Message bubbles in a chat, like WhatsApp or SMS',
        'app screen':
          'Buttons and settings of an app: calculator, bank, phone settings, a game',
        website: 'A web page or article in a browser, with an address bar',
        shopping: 'Products with prices, a cart or an order',
        map: 'A map with roads, pins or directions',
      },
    },
  },
  graphic: {
    subtype: {
      type: 'choice',
      instructions: 'What kind of picture is this?',
      criteria: {
        meme: 'A funny picture with a joke caption',
        'social post':
          'A post from Instagram, Facebook or X, with likes and comments',
        greeting: 'Good morning, festival or birthday wishes with flowers',
        quote: 'Words or a quote written over a plain or scenic background',
        poster: 'A poster, flyer, ad, sale or offer',
        art: 'A drawing, illustration, cartoon or wallpaper without text',
      },
    },
  },
  document: {
    subtype: {
      type: 'choice',
      instructions: 'What kind of document is this?',
      criteria: {
        receipt: 'A receipt, bill, invoice or payment',
        ticket: 'A ticket, boarding pass, booking or QR code',
        id: 'An ID card, passport, licence or certificate',
        notes: 'Handwriting or a whiteboard',
        page: 'A printed page, form, letter, book page or slide',
      },
    },
  },
} as const satisfies Record<ImageKind, DecisionQuestions>;

/** What is in a photo of kind `K`; a camera photo's comes from stage 1. */
export type Subtype<K extends ImageKind = ImageKind> = K extends 'camera photo'
  ? CameraContent
  : K extends Exclude<ImageKind, 'camera photo'>
  ? keyof (typeof DETAIL_QUESTIONS)[K]['subtype']['criteria']
  : never;

export type PhotoQuality =
  keyof (typeof DETAIL_QUESTIONS)['camera photo']['quality']['criteria'];

/** Display order and labels of the kinds. */
export const KIND_LABELS: Record<ImageKind, string> = {
  'camera photo': 'Camera photo',
  graphic: 'Graphic',
  screenshot: 'Screenshot',
  document: 'Document',
};

export const KINDS = Object.keys(KIND_LABELS) as ImageKind[];

/** The subtype options of a kind, in display order. */
export function subtypesOf<K extends ImageKind>(kind: K): Subtype<K>[] {
  const details = DETAIL_QUESTIONS[kind];
  return Object.keys(
    'subtype' in details ? details.subtype.criteria : CAMERA_PHOTO_CONTENT,
  ) as Subtype<K>[];
}

export const PHOTO_QUALITIES = Object.keys(
  DETAIL_QUESTIONS['camera photo'].quality.criteria,
) as PhotoQuality[];

export const SUBTYPE_LABELS: {
  [K in ImageKind]: Record<Subtype<K>, string>;
} = {
  'camera photo': {
    people: 'People',
    pets: 'Pets & animals',
    scenery: 'Places & scenery',
    food: 'Food',
    things: 'Things',
  },
  screenshot: {
    chat: 'Chat',
    'app screen': 'App screen',
    website: 'Website',
    shopping: 'Shopping',
    map: 'Map',
  },
  graphic: {
    meme: 'Meme',
    'social post': 'Social post',
    greeting: 'Greeting / wishes',
    quote: 'Quote',
    poster: 'Poster / ad',
    art: 'Art / wallpaper',
  },
  document: {
    receipt: 'Receipt / bill',
    ticket: 'Ticket / booking',
    id: 'ID / certificate',
    notes: 'Notes',
    page: 'Page / form',
  },
};

export const QUALITY_LABELS: Record<PhotoQuality, string> = {
  clear: 'Clear',
  blurry: 'Blurry',
  dark: 'Too dark or bright',
  accidental: 'Looks accidental',
};
