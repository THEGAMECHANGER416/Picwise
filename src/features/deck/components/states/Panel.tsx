import React, { useEffect } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { Icon, Text, useAmbientMotion } from '@/components';
import type { LucideIcon } from '@/components/icons';
import { withAlpha } from '@/lib/color';
import { motion } from '@/theme';

import { CARD_RADIUS } from '../../swipeMotion';

type Tone = 'neutral' | 'success' | 'danger';

export interface PanelProps {
  /** A PanelIcon, or anything else on top. */
  visual: React.ReactNode;
  title: string;
  message?: string;
  /** Below the message: progress, buttons. */
  children?: React.ReactNode;
}

/**
 * What the deck shows when there is no card to swipe: a panel in the place
 * of the cards. Each state is one file here, built on this.
 */
export function Panel({ visual, title, message, children }: PanelProps) {
  return (
    <Animated.View
      entering={FadeIn.duration(motion.duration.slow)}
      style={styles.panel}
    >
      {/* Scrolls when it can't fit (short window, large text), so the
          button never ends up under the deck's own buttons. */}
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        alwaysBounceVertical={false}
      >
        {visual}
        <Text variant="title" align="center" accessibilityRole="header">
          {title}
        </Text>
        {message ? (
          <Text variant="body" color="secondary" align="center">
            {message}
          </Text>
        ) : null}
        {children ? <View style={styles.extra}>{children}</View> : null}
      </ScrollView>
    </Animated.View>
  );
}

const ICON_COLOR = {
  neutral: 'primaryText',
  success: 'success',
  danger: 'dangerText',
} as const;

export function PanelIcon({
  icon,
  tone = 'neutral',
  breathing = false,
}: {
  icon: LucideIcon;
  tone?: Tone;
  /** A slow glow: something is going on. */
  breathing?: boolean;
}) {
  const styled = styles.useVariants({ tone });
  return (
    <View style={styles.iconSlot}>
      {breathing ? <Breath tone={tone} /> : null}
      <View style={styled.bubble}>
        <Icon icon={icon} size={30} color={ICON_COLOR[tone]} />
      </View>
    </View>
  );
}

function Breath({ tone }: { tone: Tone }) {
  const styled = styles.useVariants({ tone });
  const animate = useAmbientMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (!animate) {
      return;
    }
    t.value = 0;
    t.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.quad) }),
        withTiming(0, { duration: 1400, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
    );
    return () => cancelAnimation(t);
  }, [animate, t]);
  const style = useAnimatedStyle(() => ({
    opacity: 0.35 + t.value * 0.45,
    transform: [{ scale: 1 + t.value * 0.35 }],
  }));
  return <Animated.View style={[styled.breath, style]} />;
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
  content: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.xxl,
    paddingVertical: theme.spacing.lg,
  },
  extra: {
    alignSelf: 'stretch',
    marginTop: theme.spacing.lg,
    gap: theme.spacing.sm,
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
        neutral: { backgroundColor: theme.colors.primaryMuted },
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
        neutral: {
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
}));
