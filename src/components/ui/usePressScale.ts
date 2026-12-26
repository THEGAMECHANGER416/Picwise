import {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { motion } from '@/theme';

/**
 * Press-in scale feedback, run entirely on the UI thread. Reanimated
 * animations follow the OS "reduce motion" setting by default
 * (ReduceMotion.System), so no manual check is needed.
 */
export function usePressScale(scaleTo: number = motion.pressScale) {
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const onPressIn = () => {
    scale.value = withSpring(scaleTo, motion.spring.press);
  };
  const onPressOut = () => {
    scale.value = withSpring(1, motion.spring.press);
  };

  return { animatedStyle, onPressIn, onPressOut };
}
