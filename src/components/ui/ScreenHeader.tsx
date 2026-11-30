import React, { type ReactNode } from 'react';
import { View } from 'react-native';
import {
  useNavigation,
  useNavigationState,
  useRoute,
} from '@react-navigation/native';
import { StyleSheet } from 'react-native-unistyles';

import { ChevronLeft } from '../icons';
import { IconButton } from './IconButton';
import { Text } from './Text';

export interface ScreenHeaderProps {
  /** Large title shown under the bar (consumer-app style). */
  title?: string;
  subtitle?: string;
  /** Show a back button (defaults to true for every screen except the stack's root). */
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
  const route = useRoute();
  // Not `navigation.canGoBack()`: that's read once at render, and a preloaded
  // screen renders before it is on the stack (it would wrongly hide "back").
  // "Not the root screen" is stable for preloaded and pushed screens alike.
  const isRootScreen = useNavigationState(
    state => state.routes[0]?.key === route.key,
  );
  const showBack = back ?? !isRootScreen;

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
