import React from 'react';
import { SystemBars } from 'react-native-edge-to-edge';
import { useUnistyles } from 'react-native-unistyles';

/**
 * Status + navigation bar icon colours for the *in-app* theme (which can
 * differ from the system's). RN's StatusBar only covers the status bar, so a
 * forced dark theme on a light system would leave dark nav-bar icons on a dark
 * background. Leaf subscriber: a theme switch re-renders only this.
 */
export function ThemedSystemBars() {
  const { theme } = useUnistyles();
  return <SystemBars style={theme.dark ? 'light' : 'dark'} />;
}
