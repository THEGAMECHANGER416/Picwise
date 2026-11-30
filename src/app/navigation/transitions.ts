import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';

/**
 * App-wide screen transition. Single source of truth so every push feels the
 * same, and a stable object so the navigator never sees "new" options.
 *
 * Why `ios_from_right` on Android: native-stack transitions there are fixed
 * XML animations (`animationDuration` is iOS-only).
 * - `slide_from_right`  → config_mediumAnimTime (~400ms), no easing: sluggish.
 * - `ios_from_right`    → config_shortAnimTime (~200ms), accelerate-decelerate,
 *                          with a parallax on the outgoing screen: quick and
 *                          crisp, the feel of District/Zomato-style apps.
 * Runs entirely on the native UI thread, so JS load can't make it stutter.
 */
export const stackScreenOptions: NativeStackNavigationOptions = {
  headerShown: false,
  animation: 'ios_from_right',
};

/**
 * Media viewers fade (150ms native) like system gallery apps: a photo should
 * appear in place, not slide in as a new "page".
 */
export const viewerScreenOptions: NativeStackNavigationOptions = {
  animation: 'fade',
};
