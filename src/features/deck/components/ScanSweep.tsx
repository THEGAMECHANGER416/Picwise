import React, { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { CachedImage, Icon, useAmbientMotion } from '@/components';
import { WandSparkles } from '@/components/icons';
import type { Photo } from '@/features/gallery/api/mediaLibrary';
import { withAlpha } from '@/lib/color';

const WIDTH = 132;
const HEIGHT = 176;
const BEAM = 56;
const SWEEP_MS = 1_500;
const CROSSFADE_MS = 220;

/** The photo the AI is looking at, with a light passing over it. */
export function ScanSweep({ photo }: { photo: Photo | null }) {
  const animate = useAmbientMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (!animate) {
      return;
    }
    t.value = 0;
    t.value = withRepeat(
      withTiming(1, { duration: SWEEP_MS, easing: Easing.inOut(Easing.quad) }),
      -1,
      true,
    );
    return () => cancelAnimation(t);
  }, [animate, t]);
  const beamStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -BEAM + t.value * (HEIGHT + BEAM) }],
  }));

  return (
    <View style={styles.frame} importantForAccessibility="no-hide-descendants">
      {photo === null ? (
        <Icon icon={WandSparkles} size={30} color="primaryText" />
      ) : (
        <Animated.View
          key={photo.id}
          entering={FadeIn.duration(CROSSFADE_MS)}
          exiting={FadeOut.duration(CROSSFADE_MS)}
          style={styles.fill}
        >
          <CachedImage
            source={{ uri: photo.uri }}
            style={styles.fill}
            resizeMode={CachedImage.resizeMode.cover}
          />
        </Animated.View>
      )}
      {animate ? <Animated.View style={[styles.beam, beamStyle]} /> : null}
    </View>
  );
}

const styles = StyleSheet.create(theme => ({
  frame: {
    width: WIDTH,
    height: HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: theme.spacing.md,
    borderRadius: theme.radii.xl,
    overflow: 'hidden',
    backgroundColor: theme.colors.primaryMuted,
  },
  fill: { ...StyleSheet.absoluteFillObject },
  beam: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: BEAM,
    backgroundImage: `linear-gradient(to bottom, ${withAlpha(
      theme.colors.primary,
      0,
    )} 0%, ${withAlpha(theme.colors.primary, 0.55)} 50%, ${withAlpha(
      theme.colors.primary,
      0,
    )} 100%)`,
  },
}));
