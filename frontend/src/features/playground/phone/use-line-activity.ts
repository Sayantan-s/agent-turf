import { type MotionValue, useAnimationFrame, useMotionValue, useReducedMotion } from "motion/react";
import type { CallStatus } from "@/features/call/call-reducer";

const RING_CYCLE = 3;

/** Ring envelope in sync with the ringback cadence: 0.4 s on, 0.2 s off, 0.4 s on, 2 s off. */
function ringLevel(seconds: number) {
  const t = seconds % RING_CYCLE;
  const burst = (start: number) => {
    const local = t - start;
    if (local < 0 || local > 0.4) return 0;
    return Math.sin((local / 0.4) * Math.PI);
  };
  return Math.max(burst(0), burst(0.6)) * 0.55;
}

/**
 * Drives the orb when there is no real audio yet: a slow breath while dialing,
 * the ring cadence while ringing, rest otherwise. Writes a MotionValue so React never re-renders.
 */
export function useLineActivity(status: CallStatus): MotionValue<number> {
  const activity = useMotionValue(0);
  const reduce = useReducedMotion();

  useAnimationFrame((time) => {
    if (reduce) {
      if (activity.get() !== 0) activity.set(0);
      return;
    }
    const seconds = time / 1000;
    if (status === "ringing") activity.set(ringLevel(seconds));
    else if (status === "dialing") activity.set(0.06 + Math.sin(seconds * 2.4) * 0.04);
    else if (activity.get() !== 0) activity.set(0);
  });

  return activity;
}
