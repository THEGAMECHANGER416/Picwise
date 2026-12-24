import React, { useCallback, useEffect, useRef } from 'react';
import {
  BackHandler,
  Pressable,
  StyleSheet as NativeStyleSheet,
  View,
} from 'react-native';
import { SystemBars } from 'react-native-edge-to-edge';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';
import { scheduleOnRN } from 'react-native-worklets';

import { CachedImage, IconButton } from '@/components';
import { X } from '@/components/icons';

import type { PhotoCard } from '../cards/deckCard';
import { coverScale, type PeekFrame, peekLayout } from '../peekMotion';
import { CARD_RADIUS } from '../swipeMotion';

export interface PeekGeometry {
  /** Where the card is, relative to the overlay. */
  frame: PeekFrame;
  /** The overlay's size. */
  screen: { width: number; height: number };
}

export interface Peek extends PeekGeometry {
  card: PhotoCard;
}

const OPEN_MS = 300;
const CLOSE_MS = 220;
/** One continuous motion: quick start, long soft landing, no overshoot. */
const EASING = Easing.bezier(0.2, 0, 0, 1);
/** Start anyway if the photo takes longer than this to load. */
const LOAD_WAIT_MS = 250;
/** Share of the motion in which the photo covers the card (and its labels). */
const CROSSFADE = 0.15;

/**
 * The whole photo, uncropped, full screen: opened by holding a card, which
 * grows into it. Stays open when the finger lifts; the close button, a tap
 * or Android's back shrink it back into the card.
 */
export function PeekOverlay({
  peek,
  measure,
  onClosed,
}: {
  peek: Peek | null;
  /** Reports where the card is now, or null when it can't be measured. */
  measure: (done: (geometry: PeekGeometry | null) => void) => void;
  onClosed: () => void;
}) {
  return peek === null ? null : (
    <OpenPeek
      key={peek.card.photo.id}
      peek={peek}
      measure={measure}
      onClosed={onClosed}
    />
  );
}

function OpenPeek({
  peek,
  measure,
  onClosed,
}: {
  peek: Peek;
  measure: (done: (geometry: PeekGeometry | null) => void) => void;
  onClosed: () => void;
}) {
  const { photo } = peek.card;
  const geometry = useSharedValue({
    frame: peek.frame,
    screen: peek.screen,
    cover: coverScale(photo, peek.frame, peek.screen),
  });
  const progress = useSharedValue(0);
  const phase = useRef<'loading' | 'open' | 'closing'>('loading');

  // Once the photo is there, or it would grow as an empty frame.
  const open = useCallback(() => {
    if (phase.current === 'loading') {
      phase.current = 'open';
      progress.value = withTiming(1, { duration: OPEN_MS, easing: EASING });
    }
  }, [progress]);
  useEffect(() => {
    const timer = setTimeout(open, LOAD_WAIT_MS);
    return () => clearTimeout(timer);
  }, [open]);

  const close = useCallback(() => {
    if (phase.current === 'closing') {
      return;
    }
    phase.current = 'closing';
    // The card may have moved while the photo was open (the phone rotated,
    // the scan strip collapsed): shrink back to where it is now.
    measure(now => {
      if (now !== null) {
        geometry.value = {
          frame: now.frame,
          screen: now.screen,
          cover: coverScale(photo, now.frame, now.screen),
        };
      }
      progress.value = withTiming(
        0,
        { duration: CLOSE_MS, easing: EASING },
        () => {
          scheduleOnRN(onClosed);
        },
      );
    });
  }, [progress, geometry, photo, measure, onClosed]);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => sub.remove();
  }, [close]);

  const backdropStyle = useAnimatedStyle(() => ({ opacity: progress.value }));
  const windowStyle = useAnimatedStyle(() => {
    const { frame, screen, cover } = geometry.value;
    const layout = peekLayout(progress.value, frame, screen, cover);
    return {
      opacity: Math.min(1, progress.value / CROSSFADE),
      borderRadius: (CARD_RADIUS * (1 - progress.value)) / layout.scaleX,
      transform: [
        { translateX: layout.translateX },
        { translateY: layout.translateY },
        { scaleX: layout.scaleX },
        { scaleY: layout.scaleY },
      ],
    };
  });
  const photoStyle = useAnimatedStyle(() => {
    const { frame, screen, cover } = geometry.value;
    const layout = peekLayout(progress.value, frame, screen, cover);
    return {
      transform: [
        { scaleX: layout.photoScaleX },
        { scaleY: layout.photoScaleY },
      ],
    };
  });

  return (
    <View style={fill.root} accessibilityViewIsModal>
      <SystemBars style="light" />
      <Animated.View style={[fill.root, styles.backdrop, backdropStyle]} />
      <Animated.View style={[fill.root, fill.clip, windowStyle]}>
        <Animated.View style={[fill.root, photoStyle]}>
          <CachedImage
            source={{ uri: photo.uri }}
            style={fill.root}
            resizeMode={CachedImage.resizeMode.contain}
            onLoad={open}
          />
        </Animated.View>
      </Animated.View>
      {/* Tap anywhere to close. The button is what screen readers use. */}
      <Pressable style={fill.root} onPress={close} accessible={false} />
      <Animated.View style={[styles.close, backdropStyle]}>
        <IconButton
          icon={X}
          variant="overlay"
          accessibilityLabel="Close photo"
          onPress={close}
        />
      </Animated.View>
    </View>
  );
}

const fill = NativeStyleSheet.create({
  root: NativeStyleSheet.absoluteFill,
  clip: { overflow: 'hidden' },
});

const styles = StyleSheet.create((theme, rt) => ({
  backdrop: { backgroundColor: theme.colors.media },
  close: {
    position: 'absolute',
    top: rt.insets.top + theme.spacing.sm,
    right: rt.insets.right + theme.spacing.md,
  },
}));
