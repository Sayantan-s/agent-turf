import type { MouseEvent, PointerEvent } from "react";

/*
 * Activate-on-press for mouse input, the way macOS pop-up menus and segmented
 * controls respond on mouse-down instead of waiting for the release.
 * Touch and pen keep activating on click (a touch-down may be the start of a
 * scroll), and keyboard activation is untouched.
 */

const pressedAt = new WeakMap<EventTarget, number>();
/** A click this long after a press-activation belongs to that press. */
const CLICK_WINDOW_MS = 1000;

/** Call from onPointerDown. Returns true when it activated. */
export function activateOnPress(event: PointerEvent<HTMLElement>, activate: () => void): boolean {
  if (event.pointerType !== "mouse" || event.button !== 0 || event.ctrlKey || event.metaKey) {
    return false;
  }
  pressedAt.set(event.currentTarget, performance.now());
  activate();
  return true;
}

/** Call from onClick: true when this click is the tail of a press that already activated. */
export function wasPressActivated(event: MouseEvent<HTMLElement>): boolean {
  const at = pressedAt.get(event.currentTarget);
  if (at === undefined) return false;
  pressedAt.delete(event.currentTarget);
  return performance.now() - at < CLICK_WINDOW_MS;
}
