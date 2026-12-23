import React, { memo } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { Button } from '@/components';
import { Trash2 } from '@/components/icons';
import { formatBytes, formatCount } from '@/lib/format';
import { motion } from '@/theme';

export interface ReviewBarProps {
  /** Photos marked for deletion, every month. */
  count: number;
  bytes: number;
  /** Hidden (keeping its space) when the screen already offers Review. */
  hidden?: boolean;
  onReview: () => void;
}

/**
 * "Review 12 · 340 MB": the way to Review at any time, even while the
 * month is still being scanned. Always takes the same height, so the cards
 * never resize when it appears.
 */
export const ReviewBar = memo(function ReviewBarView({
  count,
  bytes,
  hidden = false,
  onReview,
}: ReviewBarProps) {
  return (
    <View style={styles.slot}>
      {count > 0 && !hidden ? (
        <Animated.View
          entering={FadeIn.duration(motion.duration.base)}
          exiting={FadeOut.duration(motion.duration.fast)}
        >
          <Button
            label={`Review ${formatCount(count)} to delete · ${formatBytes(
              bytes,
            )}`}
            icon={Trash2}
            variant="ghost"
            size="sm"
            onPress={onReview}
          />
        </Animated.View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create(theme => ({
  slot: {
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: theme.spacing.sm,
  },
}));
