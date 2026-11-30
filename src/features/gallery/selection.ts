/** Grid geometry needed to hit-test a touch (all values in dp). */
export interface GridGeometry {
  columns: number;
  /** Width/height of one cell (tile + gap). */
  cellSize: number;
  /** Distance from the list's top edge to the first row (insets + header). */
  contentTop: number;
  scrollY: number;
  itemCount: number;
}

/**
 * Index of the photo under a touch point (relative to the list container),
 * or null when the point isn't over a photo (header area, empty space).
 * A worklet: drag-select hit-tests on the UI thread, per finger move.
 */
export function indexAtPoint(
  x: number,
  y: number,
  grid: GridGeometry,
): number | null {
  'worklet';
  if (grid.itemCount === 0 || grid.cellSize <= 0) {
    return null;
  }
  const contentY = y + grid.scrollY - grid.contentTop;
  if (contentY < 0) {
    return null;
  }
  const row = Math.floor(contentY / grid.cellSize);
  const column = Math.min(
    grid.columns - 1,
    Math.max(0, Math.floor(x / grid.cellSize)),
  );
  const index = row * grid.columns + column;
  return index < grid.itemCount ? index : null;
}

/**
 * Indexes of every cell the finger crossed moving from cell `from` to `to`
 * (exclusive of `from`, inclusive of `to`), in order. Grid-line walk
 * (Bresenham), so a fast swipe that skips cells between two touch samples
 * still selects exactly the cells along its path, never a whole range.
 */
export function cellsOnPath(
  from: number,
  to: number,
  columns: number,
): number[] {
  let row = Math.floor(from / columns);
  let col = from % columns;
  const toRow = Math.floor(to / columns);
  const toCol = to % columns;

  const dRow = Math.abs(toRow - row);
  const dCol = Math.abs(toCol - col);
  const stepRow = row < toRow ? 1 : -1;
  const stepCol = col < toCol ? 1 : -1;
  let error = dCol - dRow;

  const cells: number[] = [];
  while (row !== toRow || col !== toCol) {
    const doubled = error * 2;
    if (doubled > -dRow) {
      error -= dRow;
      col += stepCol;
    }
    if (doubled < dCol) {
      error += dCol;
      row += stepRow;
    }
    cells.push(row * columns + col);
  }
  return cells;
}
