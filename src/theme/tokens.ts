/** Theme-independent design tokens. */

/** 4pt spacing scale. */
export const spacing = {
  none: 0,
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const radii = {
  xs: 6,
  sm: 10,
  md: 12,
  lg: 16,
  xl: 20,
  full: 9999,
} as const;

/** Minimum touch target (Material / WCAG guidance). */
export const hitTarget = 48;

export const motion = {
  /** ms. Short on purpose: UI should feel instant, motion only explains change. */
  duration: { fast: 90, base: 140, slow: 200 },
  /**
   * Reanimated `withSpring` configs, tuned to be near-critically damped
   * (no wobble) and to settle in ~150ms: UI should feel instant, not floaty.
   */
  spring: {
    press: { damping: 20, stiffness: 400, mass: 0.5 },
    snappy: { damping: 32, stiffness: 500, mass: 0.6 },
  },
  pressScale: 0.97,
} as const;

/** Unistyles breakpoints: the first must be 0. */
export const breakpoints = {
  xs: 0,
  sm: 380,
  md: 600,
  lg: 900,
} as const;

export type Spacing = keyof typeof spacing;
export type Radius = keyof typeof radii;
