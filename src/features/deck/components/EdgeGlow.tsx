import React from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { withAlpha } from '@/lib/color';

import {
  clamp,
  SWIPE_TONES,
  type SwipeDirection,
  type SwipeTone,
  type SwipeValues,
} from '../swipeMotion';

/**
 * A soft wash of colour rising from the screen edge the card is heading to,
 * in the colour of what that side does. Opacity only, driven by the swipe's
 * shared values: nothing re-renders while dragging.
 *
 * One wash per side and colour: the glow of a swiped card fades out in its
 * own colour, also when the next card's sides have others.
 */
export function EdgeGlow({ values }: { values: SwipeValues }) {
  return (
    <View style={styles.root} pointerEvents="none">
      {SWIPE_TONES.map(tone => (
        <React.Fragment key={tone}>
          <Wash direction="left" tone={tone} values={values} />
          <Wash direction="right" tone={tone} values={values} />
        </React.Fragment>
      ))}
    </View>
  );
}

function Wash({
  direction,
  tone,
  values: { glow, tones },
}: {
  direction: SwipeDirection;
  tone: SwipeTone;
  values: SwipeValues;
}) {
  const styled = styles.useVariants({ direction, tone });
  const sign = direction === 'left' ? -1 : 1;
  const animatedStyle = useAnimatedStyle(() => ({
    opacity:
      tones.value[direction] === tone ? clamp(sign * glow.value, 0, 1) : 0,
  }));
  return (
    <Animated.View style={[styled.side, animatedStyle]}>
      <View style={styled.wash} />
    </Animated.View>
  );
}

const styles = StyleSheet.create(theme => {
  /** Strongest at the screen edge. */
  const wash = (to: SwipeDirection, color: string) => ({
    backgroundImage: `linear-gradient(to ${to}, ${withAlpha(
      color,
      0.42,
    )} 0%, ${withAlpha(color, 0.12)} 45%, ${withAlpha(color, 0)} 100%)`,
  });
  const { danger, success, primary } = theme.colors;
  return {
    root: { ...StyleSheet.absoluteFillObject },
    side: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      width: '42%',
      variants: {
        direction: { left: { left: 0 }, right: { right: 0 } },
        tone: { danger: {}, success: {}, brand: {} },
      },
    },
    wash: {
      flex: 1,
      variants: {
        direction: { left: {}, right: {} },
        tone: { danger: {}, success: {}, brand: {} },
      },
      compoundVariants: [
        { direction: 'left', tone: 'danger', styles: wash('right', danger) },
        { direction: 'left', tone: 'success', styles: wash('right', success) },
        { direction: 'left', tone: 'brand', styles: wash('right', primary) },
        { direction: 'right', tone: 'danger', styles: wash('left', danger) },
        { direction: 'right', tone: 'success', styles: wash('left', success) },
        { direction: 'right', tone: 'brand', styles: wash('left', primary) },
      ],
    },
  };
});
