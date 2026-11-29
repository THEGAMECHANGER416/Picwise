import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { withScreenErrorBoundary } from '@/app/errors/boundaries';
import { GalleryScreen } from '@/features/gallery/GalleryScreen';
import { PhotoAccessScreen } from '@/features/onboarding/PhotoAccessScreen';
import { WelcomeScreen } from '@/features/onboarding/WelcomeScreen';
import { SettingsScreen } from '@/features/settings/SettingsScreen';
import { useSettingsStore } from '@/store/useSettingsStore';

import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

// Wrapped once at module scope (not per render) so screen identity is stable.
const screens = {
  Welcome: withScreenErrorBoundary(WelcomeScreen),
  PhotoAccess: withScreenErrorBoundary(PhotoAccessScreen),
  Gallery: withScreenErrorBoundary(GalleryScreen),
  Settings: withScreenErrorBoundary(SettingsScreen),
};

/**
 * Onboarding and the main app are mutually exclusive groups keyed off the
 * persisted flag: completing onboarding swaps the stack (no back-navigation
 * into onboarding), and returning users land straight in the gallery.
 */
export function RootNavigator() {
  const hasCompletedOnboarding = useSettingsStore(
    s => s.hasCompletedOnboarding,
  );

  return (
    <Stack.Navigator
      screenOptions={{ headerShown: false, animation: 'slide_from_right' }}
    >
      {hasCompletedOnboarding ? (
        <Stack.Group>
          <Stack.Screen name="Gallery" component={screens.Gallery} />
          <Stack.Screen name="Settings" component={screens.Settings} />
        </Stack.Group>
      ) : (
        <Stack.Group screenOptions={{ animation: 'fade_from_bottom' }}>
          <Stack.Screen name="Welcome" component={screens.Welcome} />
          <Stack.Screen name="PhotoAccess" component={screens.PhotoAccess} />
        </Stack.Group>
      )}
    </Stack.Navigator>
  );
}
