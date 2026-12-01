import type { DecisionQuestions } from 'llama.rn';

/**
 * What the model is asked about every photo. `choice` answers one option with
 * a probability per option; `noul` answers P(yes).
 * Typed `as const` so `decide()` infers the exact answer shape (choice keys).
 *
 * Prompting notes (d1-omni-600M):
 * - Each question is read in its own pass over the image, so every extra
 *   question costs about one more analysis. Prefer sharper wording and
 *   criteria over more questions.
 * - Concrete, visual descriptions work far better than abstract ones: the
 *   model only sees the image, not why the user took it.
 * - `noul` takes descriptions of what counts as yes and no.
 */
export const QUESTIONS = {
  category: {
    type: 'choice',
    instructions: 'What kind of image is this?',
    criteria: {
      screenshot:
        'A screen capture from a phone or computer: app screens, chats, social media posts, web pages, maps or settings, often with status bars, buttons or other on-screen interface',
      'camera roll':
        'A real-world photo taken with a camera: people, pets, places, food, objects or events',
      document:
        'Paper or a document, photographed or captured on screen: receipts, bills, IDs, forms, letters, book or notebook pages, whiteboards or printed text',
    },
  },
  is_clutter: {
    type: 'noul',
    instructions:
      'Is this image clutter that the user can safely delete to free up space?',
    criteria: {
      yes: 'Clutter: accidental or failed shots (blurry, very dark, pocket, floor or ceiling), screenshots of short-lived information (one-time codes, delivery tracking, directions, error messages, offers), memes, forwarded images and downloaded wallpapers, or photos of things needed only briefly (parking spot, price tag, a product to compare)',
      no: 'Worth keeping: people, pets, family and friends, travel, events and celebrations, meaningful places, artwork, and important documents such as IDs, certificates, contracts, tickets or medical records',
    },
  },
} as const satisfies DecisionQuestions;

export type ImageCategory = keyof (typeof QUESTIONS)['category']['criteria'];

/** Display order and labels for the category options. */
export const CATEGORY_LABELS: Record<ImageCategory, string> = {
  screenshot: 'Screenshot',
  'camera roll': 'Camera photo',
  document: 'Document',
};

export const CATEGORIES = Object.keys(CATEGORY_LABELS) as ImageCategory[];

/**
 * P(clutter) at or above which a photo is called clutter. The model's image
 * answers are not calibrated, so 0.5 is a starting point to tune on real
 * photos, not a meaningful probability.
 */
export const CLUTTER_THRESHOLD = 0.5;
