import React, {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  AccessibilityInfo,
  type LayoutChangeEvent,
  Modal,
  Pressable,
  View,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { motion } from '@/theme';

export interface SheetProps {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  /** Announced by screen readers when the sheet opens. */
  accessibilityLabel?: string;
}

/** Slide distance before the panel has been measured. */
const FALLBACK_HEIGHT = 480;
/** Extra travel so the rounded top / shadow never peeks at rest. */
const OFFSCREEN_MARGIN = 24;
const easing = Easing.out(Easing.cubic);

/**
 * Bottom sheet: dimmed backdrop (tap to dismiss), Android back to dismiss,
 * slide-in/out on the UI thread.
 *
 * Lifecycle: stays mounted while animating out (the exit is never cut off)
 * but ignores input meanwhile, so a double tap can't fire an action twice.
 * The entrance starts once the Modal window is actually on screen, and the
 * slide distance is the panel's measured height.
 */
export function Sheet({
  visible,
  onClose,
  children,
  accessibilityLabel,
}: SheetProps) {
  // Derived during render: mounted while visible, kept during the exit.
  const [mounted, setMounted] = useState(visible);
  if (visible && !mounted) {
    setMounted(true);
  }

  const progress = useSharedValue(0);
  const height = useSharedValue(FALLBACK_HEIGHT);
  const shown = useRef(false); // Modal window is on screen

  // Latest label without making the open/close effect depend on it (a label
  // change must not replay the entrance).
  const label = useRef(accessibilityLabel);
  label.current = accessibilityLabel;
  const enter = useCallback(() => {
    progress.value = withTiming(1, { duration: motion.duration.slow, easing });
    if (label.current) {
      AccessibilityInfo.announceForAccessibility(label.current);
    }
  }, [progress]);

  useEffect(() => {
    if (visible) {
      // Re-opened mid-exit: the window is still up, onShow won't fire again.
      if (shown.current) {
        enter();
      }
      return;
    }
    progress.value = withTiming(0, { duration: motion.duration.base, easing });
    // Unmount after the exit animation (plain timer: no UI→JS callback needed).
    const timer = setTimeout(() => {
      shown.current = false;
      setMounted(false);
    }, motion.duration.base);
    return () => clearTimeout(timer);
  }, [visible, progress, enter]);

  const onShow = useCallback(() => {
    shown.current = true;
    if (visible) {
      enter();
    }
  }, [visible, enter]);

  const onPanelLayout = useCallback(
    (event: LayoutChangeEvent) => {
      height.value = event.nativeEvent.layout.height;
    },
    [height],
  );

  const requestClose = useCallback(() => {
    if (visible) {
      onClose();
    }
  }, [visible, onClose]);

  const backdropStyle = useAnimatedStyle(() => ({ opacity: progress.value }));
  const panelStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: (1 - progress.value) * (height.value + OFFSCREEN_MARGIN) },
    ],
  }));

  if (!mounted) {
    return null;
  }

  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onShow={onShow}
      onRequestClose={requestClose}
    >
      <View style={styles.root} pointerEvents={visible ? 'auto' : 'none'}>
        <Animated.View style={[styles.fill, backdropStyle]}>
          <Pressable
            style={styles.backdrop}
            onPress={requestClose}
            accessibilityRole="button"
            accessibilityLabel="Dismiss"
          />
        </Animated.View>
        <Animated.View style={panelStyle} onLayout={onPanelLayout}>
          <View
            style={styles.panel}
            accessibilityViewIsModal
            accessibilityLabel={accessibilityLabel}
          >
            <View style={styles.grabber} />
            {children}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create((theme, rt) => ({
  root: { flex: 1, justifyContent: 'flex-end' },
  fill: { ...StyleSheet.absoluteFillObject },
  backdrop: { flex: 1, backgroundColor: theme.colors.overlay },
  panel: {
    backgroundColor: theme.colors.surface,
    borderTopLeftRadius: theme.radii.xl,
    borderTopRightRadius: theme.radii.xl,
    paddingTop: theme.spacing.sm,
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: rt.insets.bottom + theme.spacing.lg,
    gap: theme.spacing.lg,
  },
  grabber: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: theme.colors.borderStrong,
  },
}));
