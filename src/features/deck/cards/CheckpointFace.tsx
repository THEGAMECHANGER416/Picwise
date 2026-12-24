import React from 'react';
import { View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { Text } from '@/components';
import { CircleCheck, Trash2 } from '@/components/icons';
import { formatBytes } from '@/lib/format';

import { PanelIcon } from '../components/states/Panel';
import { photoCount } from '../copy';
import type { SwipeDirection } from '../swipeMotion';
import type { CheckpointCard } from './deckCard';
import { SwipeArrow } from './SwipeArrow';
import { type SwipeSide, swipeSides, TONE_COLORS } from './swipeSides';

export function checkpointText({ marked }: CheckpointCard) {
  return marked.count > 0
    ? {
        title: `${photoCount(marked.count)} to review · ${formatBytes(
          marked.bytes,
        )}`,
        message: 'Nothing is deleted until you review them.',
      }
    : { title: 'Batch done', message: 'Nothing to review. Ready for more?' };
}

/** What waits in Review, and what swiping to each side does. */
export function CheckpointFace({
  card,
  height,
}: {
  card: CheckpointCard;
  height: number;
}) {
  const { title, message } = checkpointText(card);
  const sides = swipeSides(card);
  return (
    <View style={styles.face}>
      {/* A card can't scroll: a short one shows only what matters most. */}
      {height >= ICON_MIN_HEIGHT ? (
        <PanelIcon
          icon={card.marked.count > 0 ? Trash2 : CircleCheck}
          tone={card.marked.count > 0 ? 'danger' : 'success'}
        />
      ) : null}
      <Text
        variant="title"
        align="center"
        maxFontSizeMultiplier={MAX_FONT_SCALE}
      >
        {title}
      </Text>
      {height >= MESSAGE_MIN_HEIGHT ? (
        <Text
          variant="body"
          color="secondary"
          align="center"
          maxFontSizeMultiplier={MAX_FONT_SCALE}
        >
          {message}
        </Text>
      ) : null}
      <View style={styles.sides}>
        <SideHint direction="left" side={sides.left} />
        <SideHint direction="right" side={sides.right} />
      </View>
    </View>
  );
}

function SideHint({
  direction,
  side,
}: {
  direction: SwipeDirection;
  side: SwipeSide;
}) {
  const styled = styles.useVariants({ tone: side.tone });
  return (
    <View style={styles.side}>
      <SwipeArrow direction={direction} color={TONE_COLORS[side.tone].text} />
      <Text
        variant="heading"
        align="center"
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        style={styled.sideLabel}
      >
        {side.label}
      </Text>
    </View>
  );
}

const ICON_MIN_HEIGHT = 380;
const MESSAGE_MIN_HEIGHT = 260;
const MAX_FONT_SCALE = 1.3;

const styles = StyleSheet.create(theme => ({
  face: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.xl,
    backgroundColor: theme.colors.surfaceMuted,
  },
  sides: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: theme.spacing.xl,
  },
  side: { flex: 1, alignItems: 'center', gap: theme.spacing.sm },
  sideLabel: {
    variants: {
      tone: {
        danger: { color: theme.colors[TONE_COLORS.danger.text] },
        success: { color: theme.colors[TONE_COLORS.success.text] },
        brand: { color: theme.colors[TONE_COLORS.brand.text] },
      },
    },
  },
}));
