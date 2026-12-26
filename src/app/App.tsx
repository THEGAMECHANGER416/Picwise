import React from 'react';
import { View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StyleSheet } from 'react-native-unistyles';

import { ToastHost } from '@/components';

import { AppErrorBoundary } from './errors/boundaries';
import { navigationTheme } from './navigation/navigationTheme';
import { RootNavigator } from './navigation/RootNavigator';
import { ThemedSystemBars } from './ThemedSystemBars';

/**
 * Nothing here subscribes to the theme: theme switches are applied natively by
 * Unistyles, so the navigator and screens never re-render because of them.
 */
export function App() {
  return (
    <GestureHandlerRootView style={styles.fill}>
      <SafeAreaProvider>
        <ThemedSystemBars />
        {/* Plain RN View: Unistyles can repaint it natively (third-party roots it can't). */}
        <View style={styles.background}>
          <AppErrorBoundary>
            <NavigationContainer theme={navigationTheme}>
              <RootNavigator />
            </NavigationContainer>
          </AppErrorBoundary>
          {/* Above all screens so a toast survives navigation (e.g. viewer → grid). */}
          <ToastHost />
        </View>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create(theme => ({
  fill: { flex: 1 },
  background: { flex: 1, backgroundColor: theme.colors.background },
}));
