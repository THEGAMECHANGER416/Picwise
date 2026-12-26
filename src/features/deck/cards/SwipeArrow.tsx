import React from 'react';
import Svg, { Path } from 'react-native-svg';
import { useUnistyles } from 'react-native-unistyles';

import type { ColorTokens } from '@/theme';

import type { SwipeDirection } from '../swipeMotion';

/** A curved arrow sweeping out to the side a card can be swiped to. */
export function SwipeArrow({
  direction,
  color,
}: {
  direction: SwipeDirection;
  color: keyof ColorTokens;
}) {
  const { theme } = useUnistyles();
  return (
    <Svg width={72} height={48} viewBox="0 0 72 48">
      <Path
        d={direction === 'left' ? LEFT : RIGHT}
        stroke={theme.colors[color]}
        strokeWidth={4}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}

const LEFT = 'M66 42 C60 16 36 8 8 14 M17.5 3.7 L8 14 L20.9 19.5';
/** LEFT, mirrored. */
const RIGHT = 'M6 42 C12 16 36 8 64 14 M54.5 3.7 L64 14 L51.1 19.5';
