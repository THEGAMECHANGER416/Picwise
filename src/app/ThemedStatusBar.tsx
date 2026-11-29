import React from 'react';
import { StatusBar } from 'react-native';
import { useUnistyles } from 'react-native-unistyles';

/** Leaf subscriber: a theme switch re-renders only this, not the app tree. */
export function ThemedStatusBar() {
  const { theme } = useUnistyles();
  return <StatusBar barStyle={theme.dark ? 'light-content' : 'dark-content'} />;
}
