export const EASE_OUT = [0.16, 1, 0.3, 1] as const;
/** Accelerating curve for things that fall (a dropped ball, a toppled block). Not for UI entrances. */
export const EASE_IN = [0.55, 0, 1, 0.45] as const;
export const EASE_IN_OUT = [0.77, 0, 0.175, 1] as const;
export const EASE_DRAWER = [0.32, 0.72, 0, 1] as const;

/** CSS string form of EASE_OUT for inline style transitions. */
export const EASE_OUT_CSS = "cubic-bezier(0.16, 1, 0.3, 1)";

/*
 * Motion vocabulary (Apple-style): springs are critically damped (bounce 0) unless a
 * gesture carried momentum, and expressed as perceptual duration rather than
 * stiffness/damping/mass. Measured settle times (±2%) are noted per token.
 */

/** Press feedback on buttons and other tappable surfaces. Settles in ~136 ms. */
export const SPRING_PRESS = {
  type: "spring",
  visualDuration: 0.12,
  bounce: 0,
} as const;

/** Content swaps - label/icon slots trading places inside a control. ~200 ms. */
export const SPRING_SWAP = {
  type: "spring",
  visualDuration: 0.18,
  bounce: 0,
} as const;

/** Overlay panel entrances - modals and sheets summoned by pointer. ~330 ms. */
export const SPRING_PANEL = {
  type: "spring",
  visualDuration: 0.3,
  bounce: 0,
} as const;

/** Shared-layout glides - pills, indicators and panels morphing between positions. ~224 ms. */
export const SPRING_LAYOUT = {
  type: "spring",
  visualDuration: 0.2,
  bounce: 0,
} as const;

/** Toggles - switch thumbs and segmented indicators. ~224 ms, no overshoot. */
export const SPRING_TOGGLE = {
  type: "spring",
  visualDuration: 0.2,
  bounce: 0,
} as const;

/** Cursor-follow physics for decorative mouse tracking (magnetic, tilt, dock). */
export const SPRING_MOUSE = {
  stiffness: 200,
  damping: 15,
  mass: 0.3,
} as const;

/** Dragged handles and fills (sliders) - critically damped `useSpring` config,
 * so the value follows the pointer butterily and never rebounds off an end. */
export const SPRING_GLIDE = {
  stiffness: 700,
  damping: 50,
  mass: 0.5,
} as const;

/** Shared-surface morphs: a trigger growing into its panel and back on one
 * weighted spring, so opening and closing travel the same path. */
export const SPRING_MORPH = {
  type: "spring",
  duration: 0.5,
  bounce: 0.22,
} as const;
