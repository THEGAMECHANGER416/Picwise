import HapticFeedback from 'react-native-haptic-feedback';

// Respect the user's system haptics setting; never fall back to a buzz.
const options = {
  enableVibrateFallback: false,
  ignoreAndroidSystemSettings: false,
} as const;

/** Single choke point for haptics so an in-app toggle can be added later. */
export const haptics = {
  light: () => HapticFeedback.trigger('impactLight', options),
  /** Android's standard long-press buzz (HapticFeedbackConstants.LONG_PRESS). */
  longPress: () => HapticFeedback.trigger('longPress', options),
  selection: () => HapticFeedback.trigger('selection', options),
  success: () => HapticFeedback.trigger('notificationSuccess', options),
  warning: () => HapticFeedback.trigger('notificationWarning', options),
};
