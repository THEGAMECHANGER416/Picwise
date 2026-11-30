import React from 'react';
import { View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { Button, Icon, Text } from '@/components';
import { RotateCcw, TriangleAlert } from '@/components/icons';
import { toAppError } from '@/lib/errors';

export interface ErrorFallbackProps {
  error: unknown;
  onRetry: () => void;
  /** 'screen' fills the whole screen (app boundary); 'inline' sits within a screen. */
  layout?: 'screen' | 'inline';
}

/**
 * Shared fallback UI. Never depends on navigation, stores or data that might
 * be what failed: it must always render.
 */
export function ErrorFallback({
  error,
  onRetry,
  layout = 'inline',
}: ErrorFallbackProps) {
  const appError = toAppError(error);

  return (
    <View
      style={layout === 'screen' ? styles.screen : styles.inline}
      accessibilityRole="alert"
    >
      <View style={styles.bubble}>
        <Icon icon={TriangleAlert} size={28} color="dangerText" />
      </View>
      <Text variant="title" align="center">
        Something went wrong
      </Text>
      <Text variant="body" color="secondary" align="center">
        {appError.userMessage} Picwise never deletes anything without your
        confirmation.
      </Text>
      {__DEV__ ? (
        <Text variant="caption" color="tertiary" align="center" selectable>
          {appError.message}
        </Text>
      ) : null}
      <Button
        label="Try again"
        icon={RotateCcw}
        onPress={onRetry}
        style={styles.action}
      />
    </View>
  );
}

const styles = StyleSheet.create((theme, rt) => ({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.xxl,
    paddingTop: rt.insets.top,
    paddingBottom: rt.insets.bottom,
    backgroundColor: theme.colors.background,
  },
  inline: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.xxl,
  },
  bubble: {
    width: 64,
    height: 64,
    borderRadius: theme.radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.dangerMuted,
    marginBottom: theme.spacing.sm,
  },
  action: { marginTop: theme.spacing.md },
}));
