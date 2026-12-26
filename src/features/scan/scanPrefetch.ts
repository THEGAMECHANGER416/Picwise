import {
  discardPrepared,
  type PreparedPhoto,
  preparePhoto,
} from '@/features/classifier/analyzePhoto';
import type { Photo } from '@/features/gallery/api/mediaLibrary';

/**
 * The next photo's export, started while the model works on the current one,
 * so the model never waits for a photo to be decoded.
 */
export interface Prefetcher {
  start: (photo: Photo | null) => void;
  /** The export of `photo`, if that's the one; drops any other. */
  take: (photo: Photo) => PreparedPhoto | null;
  drop: () => void;
}

export function createPrefetcher(): Prefetcher {
  let prepared: PreparedPhoto | null = null;

  function drop() {
    if (prepared !== null) {
      discardPrepared(prepared);
      prepared = null;
    }
  }

  return {
    start: photo => {
      drop();
      prepared = photo === null ? null : preparePhoto(photo);
    },
    take: photo => {
      if (prepared?.photoId !== photo.id) {
        drop();
        return null;
      }
      const taken = prepared;
      prepared = null;
      return taken;
    },
    drop,
  };
}
