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
 * - the selection is dropped when photos become unreadable (its back handler
 *   would otherwise swallow a press on the no-access screen) and on unmount.
 *
 * Returns whether selection mode is active.
 */
export function useSelectionLifecycle(
  photos: readonly Photo[],
  readable: boolean,
): boolean {
  const selecting = useIsSelecting();

  useEffect(() => {
    const selection = useSelectionStore.getState();
    if (selection.selected.size > 0) {
      selection.prune(new Set(photos.map(p => p.id)));
    }
  }, [photos]);

  useEffect(() => {
    if (!readable) {
      clearSelection();
    }
  }, [readable]);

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
