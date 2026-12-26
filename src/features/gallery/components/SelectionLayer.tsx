import React, { useCallback } from 'react';

import type { Photo } from '../api/mediaLibrary';
import { useSelectionStore } from '../selectionStore';
import { useDeletePhotos } from '../useDeletePhotos';
import { useSelectionLifecycle } from '../useSelectionLifecycle';
import { SelectionActionBar, SelectionHeader } from './SelectionBars';

const clearSelection = () => useSelectionStore.getState().clear();

/**
 * Everything selection mode adds over the grid: the bars, Android back and
 * the delete flow. It is a component of its own so that starting or ending a
 * selection re-renders this, not the screen with its photos.
 */
export function SelectionLayer({ photos }: { photos: readonly Photo[] }) {
  const selecting = useSelectionLifecycle(photos);
  const { requestDelete, sheet } = useDeletePhotos({
    onDeleted: clearSelection,
  });
  const deleteSelected = useCallback(
    () => requestDelete(useSelectionStore.getState().selectedPhotos()),
    [requestDelete],
  );
  const selectAll = useCallback(
    () => useSelectionStore.getState().selectAll(photos),
    [photos],
  );

  return (
    <>
      {selecting ? (
        <>
          <SelectionHeader
            available={photos.length}
            onClose={clearSelection}
            onSelectAll={selectAll}
          />
          <SelectionActionBar onDelete={deleteSelected} />
        </>
      ) : null}
      {sheet}
    </>
  );
}
