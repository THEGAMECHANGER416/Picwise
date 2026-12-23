import React, { memo, useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { Icon, Text } from '@/components';
import {
  BatteryLow,
  CircleAlert,
  Pause,
  Play,
  WandSparkles,
} from '@/components/icons';
import { formatMonthShort } from '@/features/scan/months';
import type { PauseReason, ScanStatus } from '@/features/scan/scanEngine';
import { formatCount } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { motion } from '@/theme';

import { useMonthProgress } from '../useMonthProgress';

export interface ScanStripProps {
  status: ScanStatus;
  onPause: () => void;
  onResume: () => void;
}

const PAUSED_TEXT: Record<PauseReason, string> = {
  user: 'Scan paused',
  battery: 'Paused to save battery',
  background: 'Paused while Picwise is closed',
  error: 'Scan stopped',
};

/**
 * One quiet line under the header: what the background scan is doing, with
 * a thin progress bar and a slow sheen while it works. Collapses when there
 * is nothing to say (done, or waiting on something the deck already shows).
 * Reads the scanned month's progress itself: only this line re-renders as
 * each photo is scanned, not the deck.
 */
export const ScanStrip = memo(function ScanStripView({
  status,
  onPause,
  onResume,
}: ScanStripProps) {
  const { phase, pauseReason, current } = status;
  const progress = useMonthProgress(current);
  if (phase === 'scanning' && current !== null) {
    const done = progress?.done ?? 0;
    const total = progress?.total ?? 0;
    return (
      <Animated.View
        entering={FadeIn.duration(motion.duration.slow)}
        exiting={FadeOut.duration(motion.duration.base)}
        style={styles.strip}
      >
        <View style={styles.row}>
          <Icon icon={WandSparkles} size={15} color="primaryText" />
          <Text variant="label" color="secondary" style={styles.text} tabular>
            Finding clutter in {formatMonthShort(current)}
            {total > 0
              ? ` · ${formatCount(Math.min(done, total))} / ${formatCount(
                  total,
                )}`
              : ''}
          </Text>
          <StripAction label="Pause" icon={Pause} onPress={onPause} />
        </View>
        <ProgressBar value={total > 0 ? done / total : 0} />
      </Animated.View>
    );
  }
  if (phase === 'paused' && pauseReason !== null) {
    const icon =
      pauseReason === 'battery'
        ? BatteryLow
        : pauseReason === 'error'
        ? CircleAlert
        : Pause;
    const text =
      pauseReason === 'error' && status.error
        ? `${PAUSED_TEXT.error} · ${status.error.userMessage}`
        : PAUSED_TEXT[pauseReason];
    return (
      <Animated.View
        entering={FadeIn.duration(motion.duration.slow)}
        exiting={FadeOut.duration(motion.duration.base)}
        style={styles.strip}
      >
        <View style={styles.row}>
          <Icon
            icon={icon}
            size={15}
            color={pauseReason === 'error' ? 'dangerText' : 'textSecondary'}
          />
          <Text
            variant="label"
            color="secondary"
            style={styles.text}
            numberOfLines={2}
          >
            {text}
          </Text>
          {pauseReason === 'user' || pauseReason === 'error' ? (
            <StripAction
              label={pauseReason === 'error' ? 'Retry' : 'Resume'}
              icon={Play}
              onPress={onResume}
            />
          ) : null}
        </View>
      </Animated.View>
    );
  }
  return null;
});

function StripAction({
  label,
  icon,
  onPress,
}: {
  label: string;
  icon: typeof Pause;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      hitSlop={12}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.action, pressed && styles.pressed]}
    >
      <Icon icon={icon} size={13} color="primaryText" strokeWidth={2.5} />
      <Text variant="label" color="brand">
        {label}
      </Text>
    </Pressable>
  );
}

/** Animated width, plus a soft sheen sweeping across while it works. */
function ProgressBar({ value }: { value: number }) {
  const reduceMotion = useReducedMotion();
  const width = useSharedValue(value);
  const sheen = useSharedValue(0);

  useEffect(() => {
    width.value = withTiming(Math.min(1, Math.max(0, value)), {
      duration: 400,
      easing: Easing.out(Easing.cubic),
    });
  }, [value, width]);

  useEffect(() => {
    if (reduceMotion) {
      return;
    }
    sheen.value = withRepeat(
      withTiming(1, { duration: 1600, easing: Easing.inOut(Easing.quad) }),
      -1,
      false,
    );
    return () => cancelAnimation(sheen);
  }, [reduceMotion, sheen]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${Math.max(2, width.value * 100)}%`,
  }));
  const sheenStyle = useAnimatedStyle(() => ({
    left: `${-30 + sheen.value * 130}%`,
    opacity: 1 - sheen.value * 0.6,
  }));

  return (
    <View style={styles.track} importantForAccessibility="no-hide-descendants">
      <Animated.View style={[styles.fill, fillStyle]}>
        <Animated.View style={[styles.sheen, sheenStyle]} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create(theme => ({
  strip: {
    marginHorizontal: theme.spacing.lg,
    gap: theme.spacing.xs + theme.spacing.xxs,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs },
  text: { flex: 1 },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xxs + 1,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xxs,
    borderRadius: theme.radii.full,
    backgroundColor: theme.colors.primaryMuted,
  },
  pressed: { opacity: 0.7 },
  track: {
    height: 3,
    borderRadius: theme.radii.full,
    backgroundColor: theme.colors.surfaceMuted,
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
    top: 0,
    bottom: 0,
    width: '30%',
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
    borderRadius: theme.radii.full,
  },
}));
