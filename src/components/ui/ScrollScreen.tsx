import React, { type ReactNode, useMemo } from 'react';
import { type StyleProp, View, type ViewStyle } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { withAlpha } from '@/lib/color';

export interface ScrollScreenProps {
  children: ReactNode;
  /** Styles for the scroll content (padding/gap). Safe-area insets are added for you. */
  contentContainerStyle?: StyleProp<ViewStyle>;
}

/** Scroll distance (dp) over which the status-bar scrim fades in. */
const SCRIM_FADE_DISTANCE = 24;
/** How far below the status bar the gradient keeps fading out. */
const SCRIM_TAIL = 20;

/**
 * Full-bleed scrolling screen (edge-to-edge): content starts below the status
 * bar but scrolls *under* it and under the gesture/navigation bar, staying
 * visible there. A soft gradient scrim fades in behind the status bar once
 * content is underneath, so system icons stay legible without hiding content.
 * Scroll tracking and the fade run on the UI thread.
 */
export function ScrollScreen({
  children,
  contentContainerStyle,
}: ScrollScreenProps) {
  const scrollY = useSharedValue(0);

  const onScroll = useAnimatedScrollHandler(event => {
    scrollY.value = event.contentOffset.y;
  });

  const scrimStyle = useAnimatedStyle(() => ({
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    opacity: interpolate(
      scrollY.value,
      [0, SCRIM_FADE_DISTANCE],
      [0, 1],
      'clamp',
    ),
  }));

  return (
    <View style={styles.root}>
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.insets}
      >
        {/* Separate view so caller padding never overrides the safe-area insets. */}
        <View style={contentContainerStyle}>{children}</View>
      </Animated.ScrollView>
      <Animated.View style={scrimStyle} pointerEvents="none">
        <StatusBarScrim />
      </Animated.View>
    </View>
  );
}

/**
 * Gradient from the background colour (translucent) to fully transparent.
 * Leaf subscriber: only this re-renders on theme change (gradient strings
 * are built in JS from the theme colour).
 */
function StatusBarScrim() {
  const { theme } = useUnistyles();
  const gradient = useMemo(() => {
    const bg = theme.colors.background;
    return {
      backgroundImage: `linear-gradient(to bottom, ${withAlpha(
        bg,
        0.8,
      )} 0%, ${withAlpha(bg, 0.55)} 55%, ${withAlpha(bg, 0)} 100%)`,
    };
  }, [theme.colors.background]);

  return <View style={[styles.scrim, gradient]} />;
}

const styles = StyleSheet.create((theme, rt) => ({
  root: { flex: 1, backgroundColor: theme.colors.background },
  insets: {
    paddingTop: rt.insets.top,
    paddingBottom: rt.insets.bottom,
    paddingLeft: rt.insets.left,
    paddingRight: rt.insets.right,
  },
  scrim: { height: rt.insets.top + SCRIM_TAIL },
}));
