import React, { type ReactNode } from 'react';
import { type StyleProp, View, type ViewStyle } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedScrollHandler,
  useDerivedValue,
  useSharedValue,
} from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { StatusBarScrim } from './StatusBarScrim';

export interface ScrollScreenProps {
  children: ReactNode;
  /** Styles for the scroll content (padding/gap). Safe-area insets are added for you. */
  contentStyle?: StyleProp<ViewStyle>;
  /**
   * Sticky bottom bar (e.g. the primary CTA), consumer-app style: always
   * reachable on short screens, never floating mid-screen on tall ones.
   * It owns the bottom safe-area inset.
   */
  footer?: ReactNode;
}

/** Scroll distance (dp) over which the status-bar scrim fades in. */
const SCRIM_FADE_DISTANCE = 24;

/**
 * Full-bleed scrolling screen (edge-to-edge): content starts below the status
 * bar but scrolls *under* it (and under the navigation bar when there is no
 * footer), staying visible there. A soft gradient scrim fades in behind the
 * status bar once content is underneath, so system icons stay legible.
 * Scroll tracking and the fade run on the UI thread.
 */
export function ScrollScreen({
  children,
  contentStyle,
  footer,
}: ScrollScreenProps) {
  const scrollY = useSharedValue(0);

  const onScroll = useAnimatedScrollHandler(event => {
    scrollY.value = event.contentOffset.y;
  });

  const scrimProgress = useDerivedValue(() =>
    interpolate(scrollY.value, [0, SCRIM_FADE_DISTANCE], [0, 1], 'clamp'),
  );

  const hasFooter = footer != null;

  return (
    <View style={styles.root}>
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent(hasFooter)}
      >
        {/* Separate view so caller padding never overrides the safe-area insets. */}
        <View style={contentStyle}>{children}</View>
      </Animated.ScrollView>
      {hasFooter ? <View style={styles.footer}>{footer}</View> : null}
      <StatusBarScrim progress={scrimProgress} />
    </View>
  );
}

const styles = StyleSheet.create((theme, rt) => ({
  root: { flex: 1, backgroundColor: theme.colors.background },
  scrollContent: (hasFooter: boolean) => ({
    paddingTop: rt.insets.top,
    paddingBottom: hasFooter ? theme.spacing.lg : rt.insets.bottom,
    paddingLeft: rt.insets.left,
    paddingRight: rt.insets.right,
  }),
  footer: {
    paddingTop: theme.spacing.md,
    paddingBottom: rt.insets.bottom + theme.spacing.md,
    paddingLeft: rt.insets.left + theme.spacing.lg,
    paddingRight: rt.insets.right + theme.spacing.lg,
    gap: theme.spacing.sm,
    backgroundColor: theme.colors.background,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.colors.border,
  },
}));
