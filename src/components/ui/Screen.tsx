import React, { type ReactNode } from 'react';
import { type StyleProp, View, type ViewStyle } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

type Edge = 'top' | 'bottom' | 'left' | 'right';

export interface ScreenProps {
  children: ReactNode;
  /** Which safe-area edges to pad. Omit 'top' under a native header. */
  edges?: readonly Edge[];
  style?: StyleProp<ViewStyle>;
}

const ALL_EDGES: readonly Edge[] = ['top', 'bottom', 'left', 'right'];

/**
 * Root container for fixed (non-scrolling) screens: themed background +
 * safe-area padding. Use `ScrollScreen` for scrolling content.
 *
 * Every navigator screen MUST render inside `Screen` or `ScrollScreen`:
 * navigation surfaces are transparent (so theme switches never re-render the
 * navigator), and these provide the opaque background that stops the screen
 * underneath showing through during transitions.
 *
 * Insets come from the Unistyles runtime, so they update natively (no
 * re-render) on rotation and keyboard/system-bar changes.
 */
export function Screen({ children, edges = ALL_EDGES, style }: ScreenProps) {
  return (
    <View
      style={[
        styles.root(
          edges.includes('top'),
          edges.includes('bottom'),
          edges.includes('left'),
          edges.includes('right'),
        ),
      ]}
    >
      {/*
        Caller styles go on an inner view: the root's explicit paddingLeft/Right
        (insets) would otherwise silently override a caller's paddingHorizontal.
      */}
      <View style={[styles.content, style]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create((theme, rt) => ({
  root: (top: boolean, bottom: boolean, left: boolean, right: boolean) => ({
    flex: 1,
    backgroundColor: theme.colors.background,
    paddingTop: top ? rt.insets.top : 0,
    paddingBottom: bottom ? rt.insets.bottom : 0,
    paddingLeft: left ? rt.insets.left : 0,
    paddingRight: right ? rt.insets.right : 0,
  }),
  content: { flex: 1 },
}));
