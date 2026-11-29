import React from 'react';
import { StatusBar } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';

import {
  darkNavigationTheme,
  lightNavigationTheme,
} from './navigation/navigationTheme';
import { RootNavigator } from './navigation/RootNavigator';

export function App() {
  const theme = useTheme();

  return (
    <SafeAreaProvider>
      <StatusBar barStyle={theme.dark ? 'light-content' : 'dark-content'} />
      <NavigationContainer
        theme={theme.dark ? darkNavigationTheme : lightNavigationTheme}
      >
        <RootNavigator />
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
