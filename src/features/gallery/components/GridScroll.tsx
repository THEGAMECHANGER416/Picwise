import React from 'react';
import { RefreshControl, type RefreshControlProps, View } from 'react-native';
import { ScrollView as GestureScrollView } from 'react-native-gesture-handler';
import { StyleSheet, withUnistyles } from 'react-native-unistyles';

import { useIsSelecting, useSelectionStore } from '../selectionStore';

/*
 * The grid's scrolling parts that depend on the selection. Each reads it
 * itself, so a selection starting or a drag ending never re-renders the list.
 */

/**
 * Gesture Handler's ScrollView lets the drag-select pan cancel scrolling
 * cleanly (a plain RN ScrollView would fight it). Locked during a drag.
 */
export function GridScrollView(
  props: React.ComponentProps<typeof GestureScrollView>,
) {
  const dragging = useSelectionStore(s => s.dragging);
  return <GestureScrollView {...props} scrollEnabled={!dragging} />;
}

/** Themed, and offset below the status bar (edge-to-edge). */
const ThemedRefreshControl = withUnistyles(RefreshControl, (theme, rt) => ({
  colors: [theme.colors.primary],
  progressBackgroundColor: theme.colors.surface,
  progressViewOffset: rt.insets.top,
}));

/** Pull-to-refresh, off while selecting. */
export function GridRefreshControl(props: RefreshControlProps) {
  const selecting = useIsSelecting();
  return <ThemedRefreshControl {...props} enabled={!selecting} />;
}

/** Room for the action bar, so the last row isn't hidden under it. */
export function SelectionSpacer() {
  return useIsSelecting() ? <View style={styles.spacer} /> : null;
}

const styles = StyleSheet.create({
  spacer: { height: 88 },
});
