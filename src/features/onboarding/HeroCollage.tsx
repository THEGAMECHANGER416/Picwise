import React from 'react';
import { View } from 'react-native';
import { StyleSheet, type UnistylesVariants } from 'react-native-unistyles';

import { Icon } from '@/components';
import {
  BadgeCheck,
  Copy,
  Images,
  type LucideIcon,
  ScanSearch,
  Sparkles,
  Trash2,
} from '@/components/icons';
import type { ColorTokens } from '@/theme';

type Tone = NonNullable<UnistylesVariants<typeof styles>['tone']>;

interface TileSpec {
  icon: LucideIcon;
  tone: Tone;
  color: keyof ColorTokens;
}

const ROWS: readonly (readonly TileSpec[])[] = [
  [
    { icon: Images, tone: 'muted', color: 'textSecondary' },
    { icon: Copy, tone: 'muted', color: 'textSecondary' },
    { icon: Sparkles, tone: 'brand', color: 'onPrimary' },
  ],
  [
    { icon: ScanSearch, tone: 'muted', color: 'textSecondary' },
    { icon: Trash2, tone: 'danger', color: 'dangerText' },
    { icon: BadgeCheck, tone: 'success', color: 'success' },
  ],
];

/**
 * Layout (size, centring) lives on plain styles; the variant only paints an
 * absolutely-filled background layer. Keeping layout out of variant styles
 * guarantees the painted tile always matches its measured size.
 */
function Tile({ icon, tone, color }: TileSpec) {
  const styled = styles.useVariants({ tone });
  return (
    <View style={styles.tile}>
      <View style={styled.fill} />
      <Icon icon={icon} size={26} color={color} />
    </View>
  );
}

/** Abstract "gallery being sorted" illustration built from tokens (no image assets). */
export function HeroCollage() {
  return (
    <View
      style={styles.grid}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {ROWS.map((row, r) => (
        <View key={r} style={styles.row}>
          {row.map((tile, c) => (
            <Tile key={c} {...tile} />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create(theme => ({
  grid: { gap: theme.spacing.sm },
  row: { flexDirection: 'row', gap: theme.spacing.sm },
  tile: {
    flex: 1,
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fill: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: theme.radii.lg,
    variants: {
      tone: {
        muted: { backgroundColor: theme.colors.surfaceMuted },
        brand: { backgroundColor: theme.colors.primary },
        danger: { backgroundColor: theme.colors.dangerMuted },
        success: { backgroundColor: theme.colors.successMuted },
      },
    },
  },
}));
