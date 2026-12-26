import { cellsOnPath, indexAtPoint } from '@/features/gallery/selection';
import { useSelectionStore } from '@/features/gallery/selectionStore';

// 3 columns of 100dp cells, grid starting 200dp below the list top, 10 photos.
const grid = {
  columns: 3,
  cellSize: 100,
  contentTop: 200,
  scrollY: 0,
  itemCount: 10,
};

describe('indexAtPoint', () => {
  it('maps a touch to the tile under it', () => {
    expect(indexAtPoint(10, 210, grid)).toBe(0);
    expect(indexAtPoint(250, 210, grid)).toBe(2);
    expect(indexAtPoint(150, 310, grid)).toBe(4);
  });

  it('accounts for scroll offset', () => {
    expect(indexAtPoint(10, 10, { ...grid, scrollY: 290 })).toBe(3);
  });

  it('returns null above the grid and in empty cells past the last photo', () => {
    expect(indexAtPoint(10, 150, grid)).toBeNull();
    expect(indexAtPoint(150, 510, grid)).toBeNull(); // row 3, col 1 → index 10
  });

  it('clamps past the right edge to the last column', () => {
    expect(indexAtPoint(999, 210, grid)).toBe(2);
  });

  it('handles an empty grid', () => {
    expect(indexAtPoint(10, 210, { ...grid, itemCount: 0 })).toBeNull();
  });
});

describe('cellsOnPath (3 columns)', () => {
  it('diagonal move selects only the cells crossed, not the range', () => {
    // 0 → 4: down-right diagonal. Range selection would be [1, 2, 3, 4].
    expect(cellsOnPath(0, 4, 3)).toEqual([4]);
  });

  it('straight down skips nothing and adds nothing extra', () => {
    expect(cellsOnPath(0, 6, 3)).toEqual([3, 6]);
  });

  it('straight across a row', () => {
    expect(cellsOnPath(0, 2, 3)).toEqual([1, 2]);
    expect(cellsOnPath(2, 0, 3)).toEqual([1, 0]);
  });

  it('fills a fast jump along the line', () => {
    // From top-left to 3 rows down, 2 cols right: one cell per step.
    const path = cellsOnPath(0, 11, 3);
    expect(path.at(-1)).toBe(11);
    expect(path).toHaveLength(3);
  });

  it('is empty when not moving', () => {
    expect(cellsOnPath(5, 5, 3)).toEqual([]);
  });
});

describe('useSelectionStore', () => {
  const p = (id: string, sizeBytes = 100) => ({ id, sizeBytes });

  beforeEach(() => useSelectionStore.getState().clear());

  it('adds/removes and tracks bytes incrementally', () => {
    const store = useSelectionStore.getState();
    expect(store.apply([p('a'), p('b', 50)], true)).toBe(2);
    expect(useSelectionStore.getState().totalBytes).toBe(150);

    // Re-selecting is a no-op (returns 0 changed, state object untouched).
    const before = useSelectionStore.getState().selected;
    expect(store.apply([p('a')], true)).toBe(0);
    expect(useSelectionStore.getState().selected).toBe(before);

    expect(store.apply([p('a')], false)).toBe(1);
    expect(useSelectionStore.getState().totalBytes).toBe(50);
  });

  it('toggles', () => {
    const store = useSelectionStore.getState();
    store.toggle(p('x'));
    expect(useSelectionStore.getState().selected.has('x')).toBe(true);
    store.toggle(p('x'));
    expect(useSelectionStore.getState().selected.size).toBe(0);
  });

  it('prunes ids that left the gallery', () => {
    const store = useSelectionStore.getState();
    store.apply([p('a', 10), p('b', 20)], true);
    store.prune(new Set(['b']));
    const { selected, totalBytes } = useSelectionStore.getState();
    expect([...selected.keys()]).toEqual(['b']);
    expect(totalBytes).toBe(20);
  });
});

describe('selectionStore byte accounting', () => {
  beforeEach(() => useSelectionStore.getState().clear());

  it('counts a duplicated photo once', () => {
    const a = { id: 'a', sizeBytes: 100 };
    useSelectionStore.getState().apply([a, a], true);
    expect(useSelectionStore.getState().totalBytes).toBe(100);
    useSelectionStore.getState().apply([a, a], false);
    expect(useSelectionStore.getState().totalBytes).toBe(0);
  });
});
