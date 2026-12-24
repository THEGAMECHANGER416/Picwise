import React, { useEffect } from 'react';
import { type LayoutChangeEvent, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { useAmbientMotion } from '@/components';

const SHEEN_WIDTH = 72;

/**
 * The scan's thin progress bar (decorative): animated width, plus a soft
 * sheen sweeping across while it works. The endless sheen only moves by
 * transform: animating `left` would lay out the screen again every frame.
 */
export function ScanProgressBar({
  value,
}: {
  /** 0…1 */
  value: number;
}) {
  const animate = useAmbientMotion();
  const trackWidth = useSharedValue(0);
  const onLayout = (event: LayoutChangeEvent) => {
    trackWidth.value = event.nativeEvent.layout.width;
  };
  const width = useSharedValue(value);
  const sheen = useSharedValue(0);

  useEffect(() => {
    width.value = withTiming(Math.min(1, Math.max(0, value)), {
      duration: 400,
      easing: Easing.out(Easing.cubic),
    });
  }, [value, width]);

  useEffect(() => {
    if (!animate) {
      return;
    }
    sheen.value = 0;
    sheen.value = withRepeat(
      withTiming(1, { duration: 1600, easing: Easing.inOut(Easing.quad) }),
      -1,
      false,
    );
    return () => cancelAnimation(sheen);
  }, [animate, sheen]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${Math.max(2, width.value * 100)}%`,
  }));
  const sheenStyle = useAnimatedStyle(() => {
    const filled = trackWidth.value * width.value;
    return {
      opacity: 1 - sheen.value * 0.6,
      transform: [
        { translateX: -SHEEN_WIDTH + sheen.value * (filled + SHEEN_WIDTH) },
      ],
    };
  });

  return (
    <View
      style={styles.track}
      onLayout={onLayout}
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.View style={[styles.fill, fillStyle]}>
        {animate ? <Animated.View style={[styles.sheen, sheenStyle]} /> : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create(theme => ({
  track: {
    height: 3,
    borderRadius: theme.radii.full,
    backgroundColor: theme.colors.border,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: theme.radii.full,
    backgroundColor: theme.colors.primary,
    overflow: 'hidden',
    boxShadow: `0px 0px 6px 0px ${theme.colors.primary}`,
  },
  sheen: {
    position: 'absolute',
    left: 0,
    width: SHEEN_WIDTH,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
    borderRadius: theme.radii.full,
  },
}));
