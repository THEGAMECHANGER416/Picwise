import React, { Children, Fragment, type ReactNode } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { StyleSheet, withUnistyles } from 'react-native-unistyles';

import type { ColorTokens } from '@/theme';

import { ChevronRight, type LucideIcon } from '../icons';
import { Icon } from './Icon';
import { Text } from './Text';

export interface ListRowProps {
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  iconColor?: keyof ColorTokens;
  /** Trailing value text (e.g. "0.0.1"). */
  value?: string;
  /** Trailing custom element (e.g. a badge). Overrides `value`. */
  trailing?: ReactNode;
  onPress?: () => void;
  /** An on/off row: a switch trailing, and the whole row toggles it. */
  toggle?: { value: boolean; onChange: (value: boolean) => void };
  destructive?: boolean;
}

/** Android switch in the brand colour (repaints natively on theme change). */
const ThemedSwitch = withUnistyles(Switch, theme => ({
  trackColor: { false: theme.colors.borderStrong, true: theme.colors.primary },
  thumbColor: theme.colors.surface,
}));

/** Settings-style row. Pressable rows get a chevron and a pressed highlight. */
export function ListRow({
  title,
  subtitle,
  icon,
  iconColor,
  value,
  trailing,
  onPress,
  toggle,
  destructive = false,
}: ListRowProps) {
  const content = (pressed: boolean) => (
    <View style={[styles.row, pressed && styles.pressed]}>
      {icon ? (
        <View style={styles.iconWrap}>
          <Icon
            icon={icon}
            size={18}
            color={iconColor ?? (destructive ? 'dangerText' : 'textSecondary')}
          />
        </View>
      ) : null}
      <View style={styles.body}>
        <Text variant="bodyStrong" color={destructive ? 'danger' : 'primary'}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" color="tertiary">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailing ??
        (value ? (
          <Text variant="body" color="tertiary" tabular>
            {value}
          </Text>
        ) : null)}
      {onPress ? (
        <Icon icon={ChevronRight} size={18} color="textTertiary" />
      ) : null}
    </View>
  );

  if (toggle) {
    return (
      <Pressable
        onPress={() => toggle.onChange(!toggle.value)}
        accessibilityRole="switch"
        accessibilityState={{ checked: toggle.value }}
        accessibilityLabel={title}
        accessibilityHint={subtitle}
      >
        {({ pressed }) => (
          <View style={[styles.row, pressed && styles.pressed]}>
            {icon ? (
              <View style={styles.iconWrap}>
                <Icon
                  icon={icon}
                  size={18}
                  color={iconColor ?? 'textSecondary'}
                />
              </View>
            ) : null}
            <View style={styles.body}>
              <Text variant="bodyStrong">{title}</Text>
              {subtitle ? (
                <Text variant="caption" color="tertiary">
                  {subtitle}
                </Text>
              ) : null}
            </View>
            <ThemedSwitch
              value={toggle.value}
              onValueChange={toggle.onChange}
              importantForAccessibility="no-hide-descendants"
            />
          </View>
        )}
      </Pressable>
    );
  }

  if (!onPress) {
    // One focusable element so screen readers announce the row as a unit.
    return (
      <View
        accessible
        accessibilityLabel={[title, subtitle, value].filter(Boolean).join(', ')}
      >
        {content(false)}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[title, value].filter(Boolean).join(', ')}
      accessibilityHint={subtitle}
    >
      {({ pressed }) => content(pressed)}
    </Pressable>
  );
}

export interface ListGroupProps {
  title?: string;
  footer?: string;
  children: ReactNode;
}

/** Bordered group of rows with hairline separators (inset past the icon). */
export function ListGroup({ title, footer, children }: ListGroupProps) {
  const rows = Children.toArray(children);

  return (
    <View style={styles.group}>
      {title ? (
        <Text variant="overline" color="tertiary" style={styles.groupTitle}>
          {title}
        </Text>
      ) : null}
      <View style={styles.card}>
        {rows.map((row, index) => (
          <Fragment key={index}>
            {index > 0 ? <View style={styles.separator} /> : null}
            {row}
          </Fragment>
        ))}
      </View>
      {footer ? (
        <Text variant="caption" color="tertiary" style={styles.groupTitle}>
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

const ICON_WRAP = 32;

const styles = StyleSheet.create(theme => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    minHeight: 56,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
  },
  pressed: { backgroundColor: theme.colors.surfaceMuted },
  iconWrap: {
    width: ICON_WRAP,
    height: ICON_WRAP,
    borderRadius: theme.radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.surfaceMuted,
  },
  body: { flex: 1, gap: theme.spacing.xxs },
  group: { gap: theme.spacing.sm },
  groupTitle: { paddingHorizontal: theme.spacing.xs },
  card: {
    borderRadius: theme.radii.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    overflow: 'hidden',
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: theme.colors.border,
    marginLeft: theme.spacing.lg + ICON_WRAP + theme.spacing.md,
  },
}));
