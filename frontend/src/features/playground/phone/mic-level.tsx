import { useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";

const BARS = 4;

/**
 * Caller's microphone level as four bars. Reads the analyser every frame and writes
 * transforms straight to the DOM: no React state, no re-renders.
 */
export function MicLevel({ analyser }: { analyser: AnalyserNode | null }) {
  const barsRef = useRef<(HTMLSpanElement | null)[]>([]);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!analyser || reduce) return;
    const samples = new Uint8Array(analyser.fftSize);
    let frame = 0;
    const tick = () => {
      analyser.getByteTimeDomainData(samples);
      let sum = 0;
      for (const sample of samples) {
        const centered = (sample - 128) / 128;
        sum += centered * centered;
      }
      const level = Math.min(1, Math.sqrt(sum / samples.length) * 4);
      barsRef.current.forEach((bar, index) => {
        if (!bar) return;
        const weight = [0.55, 1, 0.8, 0.45][index] ?? 1;
        bar.style.transform = `scaleY(${0.2 + Math.min(1, level * weight * 1.6) * 0.8})`;
      });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [analyser, reduce]);

  return (
    <span aria-hidden className="inline-flex h-3 items-center gap-[2px]">
      {Array.from({ length: BARS }, (_, index) => (
        <span
          key={index}
          ref={(node) => {
            barsRef.current[index] = node;
          }}
          className="h-full w-[2px] origin-center scale-y-[0.2] rounded-full bg-current"
        />
      ))}
    </span>
  );
}
