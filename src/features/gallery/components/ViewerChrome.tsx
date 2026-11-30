import React, { memo, useEffect } from 'react';
import { Pressable, StyleSheet as NativeStyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { Icon, IconButton, Text } from '@/components';
import {
  ChevronLeft,
  ChevronUp,
  Info,
  type LucideIcon,
  Trash2,
} from '@/components/icons';
import { formatCount, formatDate, formatTime } from '@/lib/format';
import { motion } from '@/theme';

import type { Photo } from '../api/mediaLibrary';

export interface ViewerChromeProps {
  photo: Photo | undefined;
  /** 1-based position and total, for the counter. */
  position: number;
  total: number;
  /** Immersive mode hides the chrome (fades, stops touches). */
  visible: boolean;
  /** Hidden from screen readers (e.g. under the details panel). */
  accessibilityHidden: boolean;
  onBack: () => void;
  onDetails: () => void;
  onDelete: () => void;
}

/**
 * The viewer's overlay: back + counter on top; date, album, swipe-up hint and
 * the Details/Delete toolbar at the bottom, over fixed gradient scrims.
 * Fades on the UI thread; invisible chrome takes no touches and is hidden
 * from TalkBack.
 */
export const ViewerChrome = memo(function ViewerChromeView({
  photo,
  position,
  total,
  visible,
  accessibilityHidden,
  onBack,
  onDetails,
  onDelete,
}: ViewerChromeProps) {
  const opacity = useSharedValue(visible ? 1 : 0);
  useEffect(() => {
    opacity.value = withTiming(visible ? 1 : 0, {
      duration: motion.duration.fast,
    });
  }, [visible, opacity]);
  const fadeStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  const pointerEvents = visible ? 'box-none' : 'none';
  const a11y = visible && !accessibilityHidden ? 'auto' : 'no-hide-descendants';

  return (
    <>
      <Animated.View
        style={[styles.topBar, scrims.top, fadeStyle]}
        pointerEvents={pointerEvents}
        importantForAccessibility={a11y}
      >
        <IconButton
          icon={ChevronLeft}
          variant="overlay"
          size="sm"
          accessibilityLabel="Go back"
          onPress={onBack}
        />
        {photo ? (
          <Text variant="label" color="onMedia" tabular>
            {`${formatCount(position)} of ${formatCount(total)}`}
          </Text>
        ) : null}
      </Animated.View>

      {photo ? (
        <Animated.View
          style={[styles.bottom, scrims.bottom, fadeStyle]}
          pointerEvents={pointerEvents}
          importantForAccessibility={a11y}
        >
          <Pressable
            onPress={onDetails}
            style={styles.info}
            accessibilityRole="button"
            accessibilityLabel={`${formatDate(photo.takenAt)}, ${formatTime(
              photo.takenAt,
            )}`}
            accessibilityHint="Shows photo details"
          >
            <View style={styles.hint}>
              <Icon icon={ChevronUp} size={18} color="onMedia" />
            </View>
            <Text variant="heading" color="onMedia">
              {formatDate(photo.takenAt)}
            </Text>
            <Text variant="caption" color="onMedia" style={styles.muted}>
              {[formatTime(photo.takenAt), photo.bucket]
                .filter(Boolean)
                .join('  ·  ')}
            </Text>
          </Pressable>
          <View style={styles.toolbar}>
            <ToolbarButton icon={Info} label="Details" onPress={onDetails} />
            <ToolbarButton icon={Trash2} label="Delete" onPress={onDelete} />
          </View>
        </Animated.View>
      ) : null}
    </>
  );
});

interface ToolbarButtonProps {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
}

/** Labeled icon action for the media toolbar (system-gallery style). */
function ToolbarButton({ icon, label, onPress }: ToolbarButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={styles.toolbarButton}
    >
      {({ pressed }) => (
        <View style={[styles.toolbarContent, pressed && styles.pressed]}>
          <Icon icon={icon} size={22} color="onMedia" />
          <Text variant="caption" color="onMedia">
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create((theme, rt) => ({
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingTop: rt.insets.top + theme.spacing.sm,
    paddingBottom: theme.spacing.xl,
    paddingLeft: rt.insets.left + theme.spacing.md,
    paddingRight: rt.insets.right + theme.spacing.md,
  },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: theme.spacing.xxxl,
    paddingBottom: rt.insets.bottom + theme.spacing.xs,
    paddingLeft: rt.insets.left,
    paddingRight: rt.insets.right,
  },
  info: {
    alignItems: 'center',
    gap: theme.spacing.xxs,
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: theme.spacing.sm,
  },
  hint: { opacity: 0.7, marginBottom: theme.spacing.xxs },
  muted: { opacity: 0.75 },
  toolbar: {
    flexDirection: 'row',
    justifyContent: 'space-evenly',
  },
  toolbarButton: { minWidth: 88, minHeight: 56 },
  toolbarContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.xxs,
  },
  pressed: { opacity: 0.6 },
}));

/** Fixed scrims (media is always on black). */
const scrims = NativeStyleSheet.create({
  top: {
    backgroundImage:
      'linear-gradient(to bottom, rgba(0, 0, 0, 0.55) 0%, rgba(0, 0, 0, 0) 100%)',
  },
  bottom: {
    backgroundImage:
      'linear-gradient(to top, rgba(0, 0, 0, 0.7) 0%, rgba(0, 0, 0, 0) 100%)',
  },
});
