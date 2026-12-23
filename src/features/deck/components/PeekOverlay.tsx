import React from 'react';
import Animated, { FadeIn, FadeOut, ZoomIn } from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { CachedImage } from '@/components';
import { motion } from '@/theme';

import type { DeckCard } from '../deckModel';

/**
 * The whole photo, uncropped, over a black backdrop: shown while a card is
 * held. Touch-through (the finger is still on the card's gesture).
 */
export function PeekOverlay({ card }: { card: DeckCard | null }) {
  if (card === null) {
    return null;
  }
  return (
    <Animated.View
      key={card.photo.id}
      entering={FadeIn.duration(motion.duration.base)}
      exiting={FadeOut.duration(motion.duration.fast)}
      style={styles.root}
      pointerEvents="none"
    >
      <Animated.View
        entering={ZoomIn.springify().damping(22).stiffness(260)}
        style={styles.fill}
      >
        <CachedImage
          source={{ uri: card.photo.uri }}
          style={styles.fill}
          resizeMode={CachedImage.resizeMode.contain}
        />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create(theme => ({
  root: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: theme.colors.media,
  },
  fill: { flex: 1 },
}));
