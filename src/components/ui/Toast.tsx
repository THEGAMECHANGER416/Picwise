import React from 'react';
import { AccessibilityInfo, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';
import { create } from 'zustand';

import { motion } from '@/theme';

import { CircleAlert, CircleCheck } from '../icons';
import { Icon } from './Icon';
import { Text } from './Text';

type ToastTone = 'success' | 'error';

interface ToastState {
  toast: { id: number; message: string; tone: ToastTone } | null;
  show: (message: string, tone?: ToastTone) => void;
}

const VISIBLE_MS = 2600;
const VISIBLE_MS_SCREEN_READER = 6000;
let nextId = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

const useToastStore = create<ToastState>()(set => ({
  toast: null,
  show: (message, tone = 'success') => {
    clearTimeout(timer);
    const id = ++nextId;
    set({ toast: { id, message, tone } });
    // A freshly mounted live region is often skipped by TalkBack; announce
    // explicitly, and keep it up longer when a screen reader is on.
    AccessibilityInfo.announceForAccessibility(message);
    AccessibilityInfo.isScreenReaderEnabled()
      .catch(() => false)
      .then(screenReader => {
        if (id === nextId) {
          clearTimeout(timer);
          timer = setTimeout(
            () => set({ toast: null }),
            screenReader ? VISIBLE_MS_SCREEN_READER : VISIBLE_MS,
          );
        }
      });
  },
}));

/** Fire-and-forget toast: `toast.show('12 photos moved to trash')`. */
export const toast = {
  show: (message: string, tone?: ToastTone) =>
    useToastStore.getState().show(message, tone),
};

/**
 * Renders the current toast above everything (mount once, near the root).
 * Keyed by id so a new toast replaces the old one with a fresh entrance.
 */
export function ToastHost() {
  const current = useToastStore(s => s.toast);

  return (
    <View style={styles.host} pointerEvents="none">
      {current ? (
        <Animated.View
          key={current.id}
          entering={FadeInDown.duration(motion.duration.base)}
          exiting={FadeOutDown.duration(motion.duration.fast)}
          style={styles.slot}
          accessibilityRole="alert"
        >
          <View style={styles.toast}>
            <Icon
              icon={current.tone === 'error' ? CircleAlert : CircleCheck}
              size={18}
              color={
                current.tone === 'error'
                  ? 'dangerOnInverse'
                  : 'successOnInverse'
              }
            />
            <Text variant="label" color="inverse" style={styles.message}>
              {current.message}
            </Text>
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create((theme, rt) => ({
  host: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: rt.insets.bottom + theme.spacing.xxl,
  },
  // Absolute slot: a replacing toast cross-fades in place instead of
  // stacking under the exiting one.
  slot: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    paddingHorizontal: theme.spacing.lg,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
    borderRadius: theme.radii.full,
    // Inverted surface: reads as a transient overlay in both themes.
    backgroundColor: theme.colors.textPrimary,
    boxShadow: theme.shadows.raised,
  },
  message: { flexShrink: 1 },
}));
