import React from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { clamp, type SwipeValues } from '../swipeMotion';

/**
 * A soft wash of colour rising from the screen edge the card is heading to:
 * red on the left (delete), green on the right (keep). Opacity only, driven
 * by the swipe's glow value: nothing re-renders while dragging.
 */
export function EdgeGlow({ values }: { values: SwipeValues }) {
  const { theme } = useUnistyles();
  const { glow } = values;

  const leftStyle = useAnimatedStyle(() => ({
    opacity: clamp(-glow.value, 0, 1),
  }));
  const rightStyle = useAnimatedStyle(() => ({
    opacity: clamp(glow.value, 0, 1),
  }));

  return (
    <View style={styles.root} pointerEvents="none">
      <Animated.View style={[styles.side, styles.left, leftStyle]}>
        <Wash id="glowLeft" color={theme.colors.danger} fromLeft />
      </Animated.View>
      <Animated.View style={[styles.side, styles.right, rightStyle]}>
        <Wash id="glowRight" color={theme.colors.success} fromLeft={false} />
      </Animated.View>
    </View>
  );
}

function Wash({
  id,
  color,
  fromLeft,
}: {
  id: string;
  color: string;
  fromLeft: boolean;
}) {
  return (
    <Svg width="100%" height="100%">
      <Defs>
        <LinearGradient
          id={id}
          x1={fromLeft ? '0' : '1'}
          y1="0"
          x2={fromLeft ? '1' : '0'}
          y2="0"
        >
          <Stop offset="0" stopColor={color} stopOpacity="0.42" />
          <Stop offset="0.45" stopColor={color} stopOpacity="0.12" />
          <Stop offset="1" stopColor={color} stopOpacity="0" />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject },
  side: { position: 'absolute', top: 0, bottom: 0, width: '42%' },
  left: { left: 0 },
  right: { right: 0 },
});
