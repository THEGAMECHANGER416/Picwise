import React, { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { Button, Icon, Text, useAmbientMotion } from '@/components';
import { Sparkles } from '@/components/icons';
import type { RemoveMode } from '@/features/gallery/api/mediaLibrary';
import { withAlpha } from '@/lib/color';
import { formatBytes, formatCount } from '@/lib/format';

export interface FreedCelebrationProps {
  count: number;
  bytes: number;
  mode: RemoveMode;
  onDone: () => void;
}

/**
 * The payoff after a batch delete: the space won back, big, with a glow
 * that blooms once and then breathes.
 */
export function FreedCelebration({
  count,
  bytes,
  mode,
  onDone,
}: FreedCelebrationProps) {
  const animate = useAmbientMotion();
  const bloom = useSharedValue(0);
  const breathe = useSharedValue(0);

  useEffect(() => {
    bloom.value = withSpring(1, { damping: 18, stiffness: 120, mass: 1 });
  }, [bloom]);

  useEffect(() => {
    if (animate) {
      breathe.value = 0;
      breathe.value = withDelay(
        600,
        withRepeat(
          withSequence(
            withTiming(1, {
              duration: 1500,
              easing: Easing.inOut(Easing.quad),
            }),
            withTiming(0, {
              duration: 1500,
              easing: Easing.inOut(Easing.quad),
            }),
          ),
          -1,
        ),
      );
    }
    return () => cancelAnimation(breathe);
  }, [breathe, animate]);

  const haloStyle = useAnimatedStyle(() => ({
    opacity: bloom.value * (0.55 + breathe.value * 0.35),
    transform: [{ scale: 0.6 + bloom.value * 0.4 + breathe.value * 0.08 }],
  }));
  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 0.5 + bloom.value * 0.5 }],
  }));

  const photos = `${formatCount(count)} photo${count === 1 ? '' : 's'}`;
  return (
    <View style={styles.root}>
      <View style={styles.hero}>
        <Animated.View style={[styles.halo, haloStyle]} />
        <Animated.View style={[styles.icon, iconStyle]}>
          <Icon icon={Sparkles} size={40} color="success" />
        </Animated.View>
      </View>
      <Animated.View
        entering={FadeInDown.delay(150).duration(300)}
        style={styles.copy}
      >
        <Text variant="display" align="center" tabular>
          {formatBytes(bytes)}
        </Text>
        <Text variant="heading" align="center">
          {mode === 'trash' ? 'cleared from your gallery' : 'freed up'}
        </Text>
        <Text variant="body" color="secondary" align="center">
          {mode === 'trash'
            ? `${photos} moved to trash. Android frees the space when Recently deleted empties (after 30 days), and you can restore them until then.`
            : `${photos} deleted for good.`}
        </Text>
      </Animated.View>
      <Animated.View
        entering={FadeInDown.delay(350).duration(300)}
        style={styles.actions}
      >
        <Button label="Keep swiping" size="lg" fullWidth onPress={onDone} />
      </Animated.View>
    </View>
  );
}

const ICON = 96;

const styles = StyleSheet.create(theme => ({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.xxl,
    gap: theme.spacing.xxl,
  },
  hero: {
    width: ICON,
    height: ICON,
    alignItems: 'center',
    justifyContent: 'center',
  },
  halo: {
    position: 'absolute',
    width: ICON,
    height: ICON,
    borderRadius: theme.radii.full,
    boxShadow: `0px 0px 60px 24px ${withAlpha(theme.colors.success, 0.5)}`,
  },
  icon: {
    width: ICON,
    height: ICON,
    borderRadius: theme.radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.successMuted,
  },
  copy: { gap: theme.spacing.sm, alignItems: 'center' },
  actions: { alignSelf: 'stretch' },
}));
