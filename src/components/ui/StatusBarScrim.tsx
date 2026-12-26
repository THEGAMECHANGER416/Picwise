import React, { useMemo } from 'react';
import { View } from 'react-native';
import Animated, {
  type SharedValue,
  useAnimatedStyle,
} from 'react-native-reanimated';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { withAlpha } from '@/lib/color';

/** How far below the status bar the gradient keeps fading out. */
const SCRIM_TAIL = 20;

export interface StatusBarScrimProps {
  /** 0 = hidden, 1 = fully visible. Driven on the UI thread. */
  progress: SharedValue<number>;
}

/**
 * Soft gradient behind the status bar for edge-to-edge screens: content stays
 * visible underneath while system icons stay legible. Render it last (on top).
 */
export function StatusBarScrim({ progress }: StatusBarScrimProps) {
  const style = useAnimatedStyle(() => ({
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    opacity: progress.value,
  }));

  return (
    <Animated.View style={style} pointerEvents="none">
      <ScrimGradient />
    </Animated.View>
  );
}

/** Leaf subscriber: only this re-renders on theme change. */
function ScrimGradient() {
  const { theme } = useUnistyles();
  const gradient = useMemo(() => {
    const bg = theme.colors.background;
    const stops = [
      `${withAlpha(bg, 0.8)} 0%`,
      `${withAlpha(bg, 0.55)} 55%`,
      `${withAlpha(bg, 0)} 100%`,
    ];
    return {
      backgroundImage: `linear-gradient(to bottom, ${stops.join(', ')})`,
    };
  }, [theme.colors.background]);

  return <View style={[styles.scrim, gradient]} />;
}

const styles = StyleSheet.create((_theme, rt) => ({
  scrim: { height: rt.insets.top + SCRIM_TAIL },
}));
