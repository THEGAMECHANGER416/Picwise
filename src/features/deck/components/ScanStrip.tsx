import React, { memo } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';
import { useShallow } from 'zustand/react/shallow';

import { Icon, Text } from '@/components';
import {
  BatteryLow,
  CircleAlert,
  type LucideIcon,
  Pause,
  Play,
  WandSparkles,
} from '@/components/icons';
import { type PauseReason, useScanStatus } from '@/features/scan/scanEngine';
import { formatCount } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { motion } from '@/theme';

import { useNextBatch } from '../batch/useFinds';
import { PAUSE_COPY } from '../copy';
import { BackgroundScanButton } from './BackgroundScanButton';
import { ScanProgressBar } from './ScanProgressBar';

export interface ScanStripProps {
  onPause: () => void;
  onResume: () => void;
}

const PAUSE_ICON: Record<PauseReason, LucideIcon> = {
  user: Pause,
  background: Pause,
  'power-saving': BatteryLow,
  'low-battery': BatteryLow,
  'enough-ready': WandSparkles,
  'enough-checked': WandSparkles,
  error: CircleAlert,
};

/**
 * One quiet line under the header while there are cards: how far the next
 * batch is, or why the scan is paused. Collapses when there is nothing to
 * say. Reads the numbers itself: only this line re-renders as photos are
 * checked, not the deck.
 */
export const ScanStrip = memo(function ScanStripView({
  onPause,
  onResume,
}: ScanStripProps) {
  const { phase, pauseReason, error } = useScanStatus(
    useShallow(s => ({
      phase: s.phase,
      pauseReason: s.pauseReason,
      error: s.error,
    })),
  );
  const { found, target } = useNextBatch({ afterOpenBatch: true });
  if (phase === 'scanning') {
    const full = found >= target;
    return (
      <Strip>
        <View style={styles.row}>
          <Icon icon={WandSparkles} size={15} color="primaryText" />
          <Text variant="label" color="secondary" style={styles.text} tabular>
            {full
              ? `Next batch ready · ${formatCount(found)} found`
              : `Next batch · ${formatCount(found)} of ${formatCount(target)}`}
          </Text>
          <StripAction label="Pause" icon={Pause} onPress={onPause} />
        </View>
        <ScanProgressBar value={found / target} />
        <BackgroundScanButton />
      </Strip>
    );
  }
  if (phase === 'paused' && pauseReason !== null) {
    const { short, action } = PAUSE_COPY[pauseReason];
    const failed = pauseReason === 'error';
    return (
      <Strip>
        <View style={styles.row}>
          <Icon
            icon={PAUSE_ICON[pauseReason]}
            size={15}
            color={failed ? 'dangerText' : 'textSecondary'}
          />
          <Text
            variant="label"
            color="secondary"
            style={styles.text}
            numberOfLines={2}
          >
            {failed && error !== null
              ? `${short} · ${error.userMessage}`
              : short}
          </Text>
          {action !== null ? (
            <StripAction label={action} icon={Play} onPress={onResume} />
          ) : null}
        </View>
      </Strip>
    );
  }
  return null;
});

function Strip({ children }: { children: React.ReactNode }) {
  return (
    <Animated.View
      entering={FadeIn.duration(motion.duration.slow)}
      exiting={FadeOut.duration(motion.duration.base)}
      style={styles.strip}
    >
      {children}
    </Animated.View>
  );
}

function StripAction({
  label,
  icon,
  onPress,
}: {
  label: string;
  icon: LucideIcon;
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
}));
