import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { withScreenErrorBoundary } from '@/app/errors/boundaries';
import { DeckScreen } from '@/features/deck/DeckScreen';
import { ReviewScreen } from '@/features/deck/ReviewScreen';
import { GalleryScreen } from '@/features/gallery/GalleryScreen';
import { PhotoViewerScreen } from '@/features/gallery/PhotoViewerScreen';
import { PhotoAccessScreen } from '@/features/onboarding/PhotoAccessScreen';
import { WelcomeScreen } from '@/features/onboarding/WelcomeScreen';
import { useScanLifecycle } from '@/features/scan/useScanLifecycle';
import { SettingsScreen } from '@/features/settings/SettingsScreen';
import { useSettingsStore } from '@/store/useSettingsStore';

import { screenVisibilityLayout } from './ScreenVisibility';
import { stackScreenOptions, viewerScreenOptions } from './transitions';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

// Wrapped once at module scope (not per render) so screen identity is stable.
const screens = {
  Welcome: withScreenErrorBoundary(WelcomeScreen),
  PhotoAccess: withScreenErrorBoundary(PhotoAccessScreen),
  Deck: withScreenErrorBoundary(DeckScreen),
  Review: withScreenErrorBoundary(ReviewScreen),
  Gallery: withScreenErrorBoundary(GalleryScreen),
  PhotoViewer: withScreenErrorBoundary(PhotoViewerScreen),
  Settings: withScreenErrorBoundary(SettingsScreen),
};

/**
 * Onboarding and the main app are mutually exclusive groups keyed off the
 * persisted flag: completing onboarding swaps the stack (no back-navigation
 * into onboarding), and returning users land straight in the swipe deck.
 * The background scan runs while the main group is shown.
 */
export function RootNavigator() {
  const hasCompletedOnboarding = useSettingsStore(
    s => s.hasCompletedOnboarding,
  );
  useScanLifecycle(hasCompletedOnboarding);

  return (
    <Stack.Navigator
      screenOptions={stackScreenOptions}
      screenLayout={screenVisibilityLayout}
    >
      {hasCompletedOnboarding ? (
        <Stack.Group>
          <Stack.Screen name="Deck" component={screens.Deck} />
          <Stack.Screen name="Review" component={screens.Review} />
          <Stack.Screen name="Gallery" component={screens.Gallery} />
          <Stack.Screen
            name="PhotoViewer"
            component={screens.PhotoViewer}
            options={viewerScreenOptions}
          />
          <Stack.Screen name="Settings" component={screens.Settings} />
        </Stack.Group>
      ) : (
        <Stack.Group>
          <Stack.Screen name="Welcome" component={screens.Welcome} />
          <Stack.Screen name="PhotoAccess" component={screens.PhotoAccess} />
        </Stack.Group>
      )}
    </Stack.Navigator>
  );
}
