import {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { motion } from '@/theme';

/**
 * Press-in scale feedback, run entirely on the UI thread.
 * Disabled when the OS "reduce motion" setting is on.
 */
export function usePressScale(scaleTo: number = motion.pressScale) {
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const onPressIn = () => {
    if (!reduceMotion) {
      scale.value = withSpring(scaleTo, motion.spring.press);
    }
  };
  const onPressOut = () => {
    scale.value = withSpring(1, motion.spring.press);
  };

  return { animatedStyle, onPressIn, onPressOut };
}
