import React from 'react';
import { StyleSheet as NativeStyleSheet, View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { CachedImage, Text } from '@/components';
import { formatBytes, formatDate } from '@/lib/format';

import type { PhotoCard } from './deckCard';

/** The photo, why it may be clutter, and the space it takes. */
export function PhotoFace({ card }: { card: PhotoCard }) {
  return (
    <>
      <CachedImage
        source={{ uri: card.photo.uri }}
        style={NativeStyleSheet.absoluteFill}
        resizeMode={CachedImage.resizeMode.cover}
      />
      {/* Darkens the bottom so the details read on any photo. */}
      <View style={styles.scrim} />
      <View style={styles.info}>
        {/* The reason to swipe it away comes first: the space it frees. */}
        <Text variant="display" color="onMedia" tabular>
          {formatBytes(card.photo.sizeBytes)}
        </Text>
        {card.reasons.length > 0 ? (
          <View style={styles.reasons}>
            {card.reasons.map(reason => (
              <View key={reason} style={styles.reason}>
                <Text variant="label" color="onMedia">
                  {reason}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
        <Text variant="caption" color="onMedia" style={styles.meta}>
          {formatDate(card.photo.takenAt)}
        </Text>
      </View>
    </>
  );
}

const styles = StyleSheet.create(theme => ({
  scrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '45%',
    // Not an SVG: that kept its first size when the card was resized.
    backgroundImage:
      'linear-gradient(to bottom, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0.72) 100%)',
  },
  info: {
    position: 'absolute',
    left: theme.spacing.lg,
    right: theme.spacing.lg,
    bottom: theme.spacing.lg,
    gap: theme.spacing.sm,
  },
  reasons: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.xs },
  reason: {
    paddingHorizontal: theme.spacing.sm + theme.spacing.xxs,
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.radii.full,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  meta: { opacity: 0.85 },
}));
