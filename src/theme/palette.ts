/**
 * Raw palette. UI code must never import this directly: use the semantic
 * tokens in `themes.ts` (via Unistyles) so light/dark stay correct.
 *
 * Direction: crisp, near-neutral greys (District / Blinkit / Zomato style)
 * with coral used sparingly as the brand accent, never as a wash.
 */
export const palette = {
  white: '#FFFFFF',
  black: '#000000',

  coral50: '#FFF1EC',
  coral100: '#FFE0D6',
  coral400: '#FF8461',
  coral500: '#FF6B4A',
  coral600: '#EB5130',
  coral700: '#C43D20',

  amber400: '#FFBE63',
  amber500: '#FFB347',
  amber600: '#C27803',
  amber50: '#FFF6E5',

  // Warm red: unmistakably "destructive", but sits with coral (no pink cast).
  red400: '#F97066',
  red500: '#F04438',
  red600: '#D92D20',
  red50: '#FEF3F2',

  green400: '#47CD89',
  green500: '#2BB673',
  green600: '#1A8F57',
  green50: '#ECFDF3',

  // Near-neutral greys with a hint of warmth (reads clean, not "beige").
  gray0: '#FFFFFF',
  gray25: '#FAFAFA',
  gray50: '#F5F5F6',
  gray100: '#EDEDEF',
  gray200: '#E2E2E5',
  gray300: '#C9C9CE',
  gray400: '#9B9BA3',
  gray500: '#76767F',
  gray600: '#57575F',
  gray700: '#3A3A40',
  gray800: '#26262A',
  gray850: '#1C1C1F',
  gray900: '#141416',
  gray950: '#0B0B0C',
} as const;
