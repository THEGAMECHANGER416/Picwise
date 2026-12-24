import React, {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
} from 'react';
import {
  type DimensionValue,
  type StyleProp,
  View,
  type ViewStyle,
} from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import type { Radius } from '@/theme';

import { useAmbientMotion } from './ambientMotion';

/** True inside a SkeletonGroup: the group owns the (single) pulse animation. */
const InGroupContext = createContext(false);

/** Opacity pulse on the UI thread; see useAmbientMotion for when it rests. */
function usePulseStyle(enabled: boolean) {
  const opacity = useSharedValue(1);
  const active = useAmbientMotion() && enabled;

  useEffect(() => {
    if (!active) {
      return;
    }
    opacity.value = 1; // always the same loop, also after a stop
    opacity.value = withRepeat(
      withTiming(0.45, { duration: 800, easing: Easing.inOut(Easing.quad) }),
      -1,
      true,
    );
    return () => cancelAnimation(opacity);
  }, [opacity, active]);

  return useAnimatedStyle(() => ({ opacity: opacity.value }));
}

export interface SkeletonGroupProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * Pulses many skeletons with ONE animation (e.g. a 30-tile loading grid),
 * instead of one animation per placeholder, and keeps them in sync.
 */
export function SkeletonGroup({ children, style }: SkeletonGroupProps) {
  const pulseStyle = usePulseStyle(true);
  return (
    <Animated.View
      style={[style, pulseStyle]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <InGroupContext.Provider value>{children}</InGroupContext.Provider>
    </Animated.View>
  );
}

export interface SkeletonProps {
  width?: DimensionValue;
  height?: DimensionValue;
  radius?: Radius;
}

/** Placeholder block. Pulses on its own, or with its SkeletonGroup. */
export function Skeleton({
  width = '100%',
  height = 16,
  radius = 'sm',
}: SkeletonProps) {
  const inGroup = useContext(InGroupContext);
  const pulseStyle = usePulseStyle(!inGroup);

  return (
    <Animated.View
      style={[{ width, height }, pulseStyle]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={styles.fill(radius)} />
    </Animated.View>
  );
}

const styles = StyleSheet.create(theme => ({
  fill: (radius: Radius) => ({
    flex: 1,
    borderRadius: theme.radii[radius],
    backgroundColor: theme.colors.skeleton,
  }),
}));
