import { useCallback, useEffect } from 'react';
import { BackHandler } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

import type { Photo } from './api/mediaLibrary';
import { useIsSelecting, useSelectionStore } from './selectionStore';

const clearSelection = () => useSelectionStore.getState().clear();

/**
 * Keeps the grid selection consistent with the screen around it:
 * - photos that disappear (deleted, reloaded away) leave the selection;
 * - Android back exits selection mode instead of leaving the screen;
 * - the selection is dropped on unmount: leaving the screen, or photos
 *   becoming unreadable (the grid makes way for the no-access screen).
 *
 * Returns whether selection mode is active.
 */
export function useSelectionLifecycle(photos: readonly Photo[]): boolean {
  const selecting = useIsSelecting();

  useEffect(() => {
    const selection = useSelectionStore.getState();
    if (selection.selected.size > 0) {
      selection.prune(new Set(photos.map(p => p.id)));
    }
  }, [photos]);

  useEffect(() => clearSelection, []);

  useFocusEffect(
    useCallback(() => {
      if (!selecting) {
        return;
      }
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        clearSelection();
        return true;
      });
      return () => sub.remove();
    }, [selecting]),
  );

  return selecting;
}
