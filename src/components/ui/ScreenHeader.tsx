import React, { type ReactNode } from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { StyleSheet } from 'react-native-unistyles';

import { ChevronLeft } from '../icons';
import { IconButton } from './IconButton';
import { Text } from './Text';

export interface ScreenHeaderProps {
  /** Large title shown under the bar (consumer-app style). */
  title?: string;
  subtitle?: string;
  /** Show a back button (defaults to true when there is a screen to go back to). */
  back?: boolean;
  /** Trailing actions (e.g. IconButtons). */
  right?: ReactNode;
}

/**
 * Themed in-content header: compact action bar + large title. Replaces the
 * native header so it repaints with the theme natively and scrolls with the
 * content (edge-to-edge).
 */
export function ScreenHeader({
  title,
  subtitle,
  back,
  right,
}: ScreenHeaderProps) {
  const navigation = useNavigation();
  const showBack = back ?? navigation.canGoBack();

  return (
    <View style={styles.container}>
      {showBack || right ? (
        <View style={styles.bar}>
          {showBack ? (
            <IconButton
              icon={ChevronLeft}
              accessibilityLabel="Go back"
              onPress={() => navigation.goBack()}
            />
          ) : (
            <View />
          )}
          <View style={styles.right}>{right}</View>
        </View>
      ) : null}
      {title ? (
        <View style={styles.titles}>
          <Text variant="title" accessibilityRole="header">
            {title}
          </Text>
          {subtitle ? (
            <Text variant="body" color="secondary">
              {subtitle}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create(theme => ({
  container: { gap: theme.spacing.sm },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    // Pull the 48dp touch target to the edge so the glyph aligns with content.
    marginHorizontal: -theme.spacing.md,
  },
  right: { flexDirection: 'row', alignItems: 'center' },
  titles: { gap: theme.spacing.xxs },
}));
