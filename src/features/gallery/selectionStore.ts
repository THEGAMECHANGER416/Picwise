import { create } from 'zustand';

/** Minimal photo info selection needs (keeps the store decoupled from Photo). */
export interface SelectablePhoto {
  id: string;
  sizeBytes: number;
}

interface SelectionState {
  /** id → sizeBytes. Immutable: replaced on every change. */
  selected: ReadonlyMap<string, number>;
  /** Sum of selected sizes, maintained incrementally (no O(n) re-sum). */
  totalBytes: number;
  /**
   * True while a drag-select gesture is active. Background reloads wait for
   * it to end: shifting the grid under the finger would select wrong photos.
   */
  dragging: boolean;
  setDragging: (dragging: boolean) => void;
  /** Adds or removes photos in one update; returns how many actually changed. */
  apply: (photos: readonly SelectablePhoto[], select: boolean) => number;
  toggle: (photo: SelectablePhoto) => void;
  selectAll: (photos: readonly SelectablePhoto[]) => void;
  /** Drops ids no longer in the gallery (after deletes / reloads). */
  prune: (existing: ReadonlySet<string>) => void;
  clear: () => void;
  /** Snapshot of the selection, e.g. to hand to the delete flow. */
  selectedPhotos: () => SelectablePhoto[];
}

const EMPTY: ReadonlyMap<string, number> = new Map();

/**
 * Grid selection lives outside React screen state on purpose: each tile
 * subscribes to *its own* `selected` flag, so a drag that selects one more
 * tile re-renders exactly that tile (not the screen or the list).
 */
export const useSelectionStore = create<SelectionState>()((set, get) => ({
  selected: EMPTY,
  totalBytes: 0,
  dragging: false,

  setDragging: dragging => {
    if (get().dragging !== dragging) {
      set({ dragging });
    }
  },

  apply: (photos, select) => {
    const { selected, totalBytes } = get();
    let next: Map<string, number> | null = null;
    let bytes = totalBytes;
    for (const photo of photos) {
      // Check the map being built, so duplicate ids are counted once.
      if ((next ?? selected).has(photo.id) === select) {
        continue;
      }
      next ??= new Map(selected);
      if (select) {
        next.set(photo.id, photo.sizeBytes);
        bytes += photo.sizeBytes;
      } else {
        next.delete(photo.id);
        bytes -= photo.sizeBytes;
      }
    }
    if (!next) {
      return 0;
    }
    const changed = Math.abs(next.size - selected.size);
    set({ selected: next, totalBytes: bytes });
    return changed;
  },

  toggle: photo => {
    get().apply([photo], !get().selected.has(photo.id));
  },

  selectAll: photos => get().apply(photos, true),

  prune: existing => {
    const { selected } = get();
    const stale = [...selected.keys()].filter(id => !existing.has(id));
    if (stale.length > 0) {
      get().apply(
        stale.map(id => ({ id, sizeBytes: selected.get(id) ?? 0 })),
        false,
      );
    }
  },

  selectedPhotos: () =>
    Array.from(get().selected, ([id, sizeBytes]) => ({ id, sizeBytes })),

  clear: () => {
    if (get().selected.size > 0) {
      set({ selected: EMPTY, totalBytes: 0 });
    }
  },
}));

/** True while anything is selected (drives selection mode). */
export const useIsSelecting = () => useSelectionStore(s => s.selected.size > 0);

/** Per-tile subscription: re-renders only when this photo's state flips. */
export const useIsSelected = (id: string) =>
  useSelectionStore(s => s.selected.has(id));
