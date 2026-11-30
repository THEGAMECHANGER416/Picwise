import React, { useEffect, useState } from 'react';
import { type LayoutChangeEvent, Pressable, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { haptics } from '@/lib/haptics';
import { motion } from '@/theme';

import { Text } from './Text';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

export interface SegmentedControlProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel?: string;
}

const PADDING = 3;

/**
 * Pill segmented control. The selection thumb slides on the UI thread, so
 * the animation stays smooth even while JS is busy (e.g. applying a theme).
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: SegmentedControlProps<T>) {
  const reduceMotion = useReducedMotion();
  const [segmentWidth, setSegmentWidth] = useState(0);
  const index = Math.max(
    0,
    options.findIndex(o => o.value === value),
  );
  const translateX = useSharedValue(0);
  const width = useSharedValue(0);

  // Follows the selected value, including changes made elsewhere.
  useEffect(() => {
    if (segmentWidth === 0) {
      return;
    }
    const target = index * segmentWidth;
    translateX.value = reduceMotion
      ? target
      : withSpring(target, motion.spring.snappy);
  }, [index, segmentWidth, reduceMotion, translateX]);

  const thumbStyle = useAnimatedStyle(() => ({
    position: 'absolute',
    top: PADDING,
    bottom: PADDING,
    left: PADDING,
    width: width.value,
    transform: [{ translateX: translateX.value }],
  }));

  const onLayout = (event: LayoutChangeEvent) => {
    const next =
      (event.nativeEvent.layout.width - PADDING * 2) / options.length;
    width.value = next;
    translateX.value = index * next; // no animation on first layout
    setSegmentWidth(next);
  };

  return (
    <View
      style={styles.track}
      onLayout={onLayout}
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
    >
      <Animated.View style={thumbStyle} pointerEvents="none">
        <View style={styles.thumb} />
      </Animated.View>
      {options.map(option => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            style={styles.segment}
            onPress={() => {
              if (!selected) {
                haptics.selection();
                onChange(option.value);
              }
            }}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            // 36dp visual height; the touch target is the full 48dp.
            hitSlop={SEGMENT_HIT_SLOP}
            accessibilityLabel={option.label}
          >
            <Text variant="label" color={selected ? 'primary' : 'tertiary'}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const SEGMENT_HIT_SLOP = { top: 6, bottom: 6 } as const;

const styles = StyleSheet.create(theme => ({
  track: {
    flexDirection: 'row',
    padding: PADDING,
    borderRadius: theme.radii.md,
    backgroundColor: theme.colors.surfaceMuted,
  },
  thumb: {
    flex: 1,
    borderRadius: theme.radii.sm,
    backgroundColor: theme.dark
      ? theme.colors.borderStrong
      : theme.colors.surface,
    boxShadow: theme.dark
      ? '0px 0px 0px rgba(0, 0, 0, 0)'
      : '0px 1px 3px rgba(11, 11, 12, 0.10)',
  },
  segment: {
    flex: 1,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
