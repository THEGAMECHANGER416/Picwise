import React, { useCallback, useEffect } from 'react';
import {
  BackHandler,
  type LayoutChangeEvent,
  Pressable,
  ScrollView,
  StyleSheet as NativeStyleSheet,
  View,
} from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';
import { scheduleOnRN } from 'react-native-worklets';

import { ListRow, Text } from '@/components';
import {
  Calendar,
  FileImage,
  Folder,
  HardDrive,
  Ruler,
} from '@/components/icons';
import { ClassificationSection } from '@/features/classifier/components/ClassificationSection';
import {
  formatBytes,
  formatDateTime,
  formatImageType,
  formatMegapixels,
} from '@/lib/format';

import type { Photo } from '../api/mediaLibrary';
import {
  progressForDrag,
  settleTo,
  shouldEndOpen,
} from '../detailsPanelMotion';

export interface PhotoDetailsPanelProps {
  photo: Photo | undefined;
  /** 0 closed … 1 open. Owned by the viewer, driven by gestures on the UI thread. */
  progress: SharedValue<number>;
  /** Measured panel height, shared with the swipe-up gesture that opens it. */
  height: SharedValue<number>;
  /** Settled open state (controls touch handling + Android back). */
  open: boolean;
  /** Backdrop tap / Android back: the owner animates closed. */
  onRequestClose: () => void;
  /** The panel's own drag settled (already animating there): sync state only. */
  onDragSettled: (open: boolean) => void;
}

/**
 * Interactive metadata panel: it follows the finger while you swipe up on the
 * photo (or drag it back down) instead of appearing after the gesture.
 * Rendered in-screen (not a Modal) so a gesture can drive it from its first
 * frame. Close by dragging down, tapping the backdrop, or Android back.
 */
export function PhotoDetailsPanel({
  photo,
  progress,
  height,
  open,
  onRequestClose,
  onDragSettled,
}: PhotoDetailsPanelProps) {
  const dragStart = useSharedValue(0);

  // Android back closes the panel first (before leaving the viewer).
  useEffect(() => {
    if (!open) {
      return;
    }
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onRequestClose();
      return true;
    });
    return () => sub.remove();
  }, [open, onRequestClose]);

  const dragDown = usePanGesture({
    enabled: open,
    activeOffsetY: 10,
    failOffsetX: [-20, 20],
    onActivate: () => {
      'worklet';
      dragStart.value = progress.value;
    },
    onUpdate: event => {
      'worklet';
      progress.value = progressForDrag(
        dragStart.value,
        event.translationY,
        height.value,
      );
    },
    onDeactivate: event => {
      'worklet';
      const stayOpen = shouldEndOpen(progress.value, event.velocityY);
      progress.value = settleTo(stayOpen, event.velocityY, height.value);
      if (!stayOpen) {
        scheduleOnRN(onDragSettled, false);
      }
    },
  });

  const onPanelLayout = useCallback(
    (event: LayoutChangeEvent) => {
      height.value = event.nativeEvent.layout.height;
    },
    [height],
  );

  const backdropStyle = useAnimatedStyle(() => ({ opacity: progress.value }));
  const panelStyle = useAnimatedStyle(() => ({
    // Fully off-screen at 0 (plus a margin so the rounding never peeks).
    // Invisible until measured, so it can't flash on the first frame.
    opacity: height.value > 0 ? 1 : 0,
    transform: [{ translateY: (1 - progress.value) * (height.value + 24) }],
  }));
  const a11y = open ? 'auto' : 'no-hide-descendants';

  const hasSize = photo !== undefined && photo.width > 0 && photo.height > 0;

  return (
    <View style={NativeStyleSheet.absoluteFill} pointerEvents="box-none">
      <Animated.View
        style={[layout.fill, backdropStyle]}
        pointerEvents={open ? 'auto' : 'none'}
        importantForAccessibility={a11y}
      >
        <Pressable
          style={[layout.fill, styles.backdrop]}
          onPress={onRequestClose}
          accessibilityRole="button"
          accessibilityLabel="Close details"
        />
      </Animated.View>
      <GestureDetector gesture={dragDown}>
        <Animated.View
          style={[layout.bottom, panelStyle]}
          onLayout={onPanelLayout}
          pointerEvents={open ? 'auto' : 'none'}
          importantForAccessibility={a11y}
        >
          <View style={styles.panel}>
            <View style={styles.grabber} />
            <Text variant="title" accessibilityRole="header">
              Details
            </Text>
            {photo ? (
              // Scrolls only when it can't fit (landscape); otherwise inert.
              <ScrollView
                style={styles.rows}
                bounces={false}
                overScrollMode="never"
                showsVerticalScrollIndicator={false}
              >
                <ListRow
                  icon={Calendar}
                  title={formatDateTime(photo.takenAt)}
                  subtitle="Taken"
                />
                {photo.name ? (
                  <ListRow
                    icon={FileImage}
                    title={photo.name}
                    subtitle="File"
                  />
                ) : null}
                {photo.bucket ? (
                  <ListRow
                    icon={Folder}
                    title={photo.bucket}
                    subtitle="Album"
                  />
                ) : null}
                <ListRow
                  icon={HardDrive}
                  title={formatBytes(photo.sizeBytes)}
                  subtitle={formatImageType(photo.mimeType)}
                />
                {hasSize ? (
                  <ListRow
                    icon={Ruler}
                    title={`${photo.width} × ${photo.height}`}
                    subtitle={formatMegapixels(photo.width, photo.height)}
                  />
                ) : null}
                <ClassificationSection photoId={photo.id} />
              </ScrollView>
            ) : null}
          </View>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

/** The panel never covers more than this much of the screen. */
const MAX_HEIGHT_RATIO = 0.85;

/** Theme-independent layout (static, no repaint needed). */
const layout = NativeStyleSheet.create({
  fill: { flex: 1 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});

const styles = StyleSheet.create((theme, rt) => ({
  backdrop: { backgroundColor: theme.colors.overlay },
  panel: {
    backgroundColor: theme.colors.surface,
    borderTopLeftRadius: theme.radii.xl,
    borderTopRightRadius: theme.radii.xl,
    paddingTop: theme.spacing.sm,
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: rt.insets.bottom + theme.spacing.lg,
    gap: theme.spacing.md,
    maxHeight: rt.screen.height * MAX_HEIGHT_RATIO,
  },
  grabber: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: theme.colors.borderStrong,
  },
  // ListRow has its own horizontal padding; align it with the panel's.
  rows: { marginHorizontal: -theme.spacing.lg },
}));
