import HapticFeedback from 'react-native-haptic-feedback';

// Respect the user's system haptics setting; never fall back to a buzz.
const options = {
  enableVibrateFallback: false,
  ignoreAndroidSystemSettings: false,
} as const;

/**
 * Single choke point for haptics so an in-app toggle can be added later.
 * Phones with a simple motor get plain pulses; the library's were too short
 * to feel, see patches/README.md.
 */
export const haptics = {
  light: () => HapticFeedback.trigger('impactLight', options),
  /**
   * Not 'longPress': that goes through View.performHapticFeedback, which
   * phones without built-in haptic effects may silently ignore.
   */
  longPress: () => HapticFeedback.trigger('impactMedium', options),
  selection: () => HapticFeedback.trigger('selection', options),
  success: () => HapticFeedback.trigger('notificationSuccess', options),
  warning: () => HapticFeedback.trigger('notificationWarning', options),
};
