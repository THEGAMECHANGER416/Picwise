import React, { useEffect } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { Button, Icon, Text } from '@/components';
import {
  ChevronRight,
  Download,
  type LucideIcon,
  Play,
  Sparkles,
  Trash2,
  WandSparkles,
} from '@/components/icons';
import type { ModelStatus } from '@/features/classifier/api/modelFiles';
import { describeProgress } from '@/features/classifier/modelStatusText';
import { formatMonthShort, type MonthKey } from '@/features/scan/months';
import type { PauseReason } from '@/features/scan/scanEngine';
import { withAlpha } from '@/lib/color';
import { formatBytes, formatCount } from '@/lib/format';
import { motion } from '@/theme';

import { PAUSE_COPY } from '../pauseCopy';
import { CARD_RADIUS } from './SwipeCard';

/**
 * What the deck shows when it has no card to swipe. One card-shaped panel,
 * the same size as a photo card, so nothing jumps when cards arrive.
 */

interface PanelProps {
  icon: LucideIcon;
  tone?: 'brand' | 'success' | 'danger';
  title: string;
  message?: string;
  /** A breathing glow around the icon (work in progress). */
  breathing?: boolean;
  children?: React.ReactNode;
}

function Panel({
  icon,
  tone = 'brand',
  title,
  message,
  breathing = false,
  children,
}: PanelProps) {
  const styled = styles.useVariants({ tone });
  return (
    <Animated.View
      entering={FadeIn.duration(motion.duration.slow)}
      style={styles.panel}
    >
      {/* Scrolls when it can't fit (short window, large text), so the
          button never ends up under the deck's own buttons. */}
      <ScrollView
        contentContainerStyle={styles.panelContent}
        showsVerticalScrollIndicator={false}
        alwaysBounceVertical={false}
      >
        <View style={styles.iconSlot}>
          {breathing ? <Breath tone={tone} /> : null}
          <View style={styled.bubble}>
            <Icon
              icon={icon}
              size={30}
              color={
                tone === 'success'
                  ? 'success'
                  : tone === 'danger'
                  ? 'dangerText'
                  : 'primaryText'
              }
            />
          </View>
        </View>
        <Text variant="title" align="center" accessibilityRole="header">
          {title}
        </Text>
        {message ? (
          <Text variant="body" color="secondary" align="center">
            {message}
          </Text>
        ) : null}
        {children ? <View style={styles.actions}>{children}</View> : null}
      </ScrollView>
    </Animated.View>
  );
}

/** A soft ring that slowly swells and fades: "working on it". */
function Breath({ tone }: { tone: NonNullable<PanelProps['tone']> }) {
  const styled = styles.useVariants({ tone });
  const reduceMotion = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) {
      return;
    }
    t.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.quad) }),
        withTiming(0, { duration: 1400, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
    );
    return () => cancelAnimation(t);
  }, [reduceMotion, t]);
  const style = useAnimatedStyle(() => ({
    opacity: 0.35 + t.value * 0.45,
    transform: [{ scale: 1 + t.value * 0.35 }],
  }));
  return <Animated.View style={[styled.breath, style]} />;
}

// ------------------------------------------------------------------ states

export function ModelNeededState({
  status,
  onDownload,
}: {
  status: ModelStatus | null;
  onDownload: () => void;
}) {
  const progress = status ? describeProgress(status) : null;
  if (progress !== null) {
    return (
      <Panel
        icon={Download}
        title="Getting the AI ready"
        message={`${progress}. Scanning starts as soon as it's done.`}
        breathing
      />
    );
  }
  return (
    <Panel
      icon={WandSparkles}
      title="Let's find your clutter"
      message="Picwise uses an AI model that runs only on your phone to spot screenshots, memes, blurry shots and other clutter. Your photos never leave the device."
    >
      <Button
        label={
          status?.state === 'failed'
            ? 'Try the download again'
            : 'Download the AI model'
        }
        icon={Download}
        size="lg"
        onPress={onDownload}
      />
    </Panel>
  );
}

export function ScanningState({
  month,
  done,
  total,
}: {
  month: MonthKey;
  done: number;
  total: number;
}) {
  return (
    <Panel
      icon={WandSparkles}
      title="Looking for clutter…"
      message={
        total > 0
          ? `${formatCount(Math.min(done, total))} of ${formatCount(
              total,
            )} photos from ${formatMonthShort(
              month,
            )} checked. Cards appear here as soon as they're found.`
          : `Cards from ${formatMonthShort(
              month,
            )} appear here as soon as they're found.`
      }
      breathing
    />
  );
}

/** The scan is paused before this month was done: why, and how to go on. */
export function PausedState({
  month,
  started,
  reason,
  errorMessage,
  onResume,
}: {
  month: MonthKey;
  /** Part of the month is scanned already. */
  started: boolean;
  reason: PauseReason;
  errorMessage?: string;
  onResume: () => void;
}) {
  const { long, action } = PAUSE_COPY[reason];
  const name = formatMonthShort(month);
  return (
    <Panel
      icon={Sparkles}
      title={
        started
          ? `${name} isn't fully scanned yet`
          : `${name} isn't scanned yet`
      }
      message={errorMessage ?? long}
    >
      {action !== null ? (
        <Button label={action} icon={Play} size="lg" onPress={onResume} />
      ) : null}
    </Panel>
  );
}

export function MonthDoneState({
  month,
  markedCount,
  markedBytes,
  nextMonth,
  onReview,
  onNextMonth,
}: {
  month: MonthKey;
  markedCount: number;
  markedBytes: number;
  nextMonth: MonthKey | null;
  onReview: () => void;
  onNextMonth: (month: MonthKey) => void;
}) {
  const next =
    nextMonth !== null ? (
      <Button
        label={`Next: ${formatMonthShort(nextMonth)}`}
        icon={ChevronRight}
        variant={markedCount > 0 ? 'ghost' : 'primary'}
        size="lg"
        onPress={() => onNextMonth(nextMonth)}
      />
    ) : null;

  if (markedCount > 0) {
    return (
      <Panel
        icon={Trash2}
        tone="danger"
        title={`${formatMonthShort(month)} is sorted`}
        message={`You picked ${formatCount(markedCount)} photo${
          markedCount === 1 ? '' : 's'
        } to delete · ${formatBytes(
          markedBytes,
        )}. Nothing is deleted until you review them.`}
      >
        <Button
          label={`Review ${formatCount(markedCount)} photo${
            markedCount === 1 ? '' : 's'
          }`}
          variant="danger"
          size="lg"
          onPress={onReview}
        />
        {next}
      </Panel>
    );
  }
  return (
    <Panel
      icon={Sparkles}
      tone="success"
      title={`${formatMonthShort(month)} is clean`}
      message="Nothing left that looks like clutter here."
    >
      {next}
    </Panel>
  );
}

const BUBBLE = 76;

const styles = StyleSheet.create(theme => ({
  panel: {
    flex: 1,
    overflow: 'hidden',
    borderRadius: CARD_RADIUS,
    backgroundColor: theme.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  panelContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.xxl,
    paddingVertical: theme.spacing.lg,
  },
  iconSlot: {
    width: BUBBLE,
    height: BUBBLE,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: theme.spacing.md,
  },
  bubble: {
    width: BUBBLE,
    height: BUBBLE,
    borderRadius: theme.radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    variants: {
      tone: {
        brand: { backgroundColor: theme.colors.primaryMuted },
        success: { backgroundColor: theme.colors.successMuted },
        danger: { backgroundColor: theme.colors.dangerMuted },
      },
    },
  },
  breath: {
    position: 'absolute',
    width: BUBBLE,
    height: BUBBLE,
    borderRadius: theme.radii.full,
    variants: {
      tone: {
        brand: {
          boxShadow: `0px 0px 28px 8px ${withAlpha(
            theme.colors.primary,
            0.45,
          )}`,
        },
        success: {
          boxShadow: `0px 0px 28px 8px ${withAlpha(
            theme.colors.success,
            0.45,
          )}`,
        },
        danger: {
          boxShadow: `0px 0px 28px 8px ${withAlpha(theme.colors.danger, 0.45)}`,
        },
      },
    },
  },
  actions: {
    alignSelf: 'stretch',
    marginTop: theme.spacing.lg,
    gap: theme.spacing.sm,
  },
}));
