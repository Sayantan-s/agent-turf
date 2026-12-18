/**
 * Synthesized telephony tones, so the playground sounds like a phone line
 * without shipping audio files.
 */

let sharedContext: AudioContext | null = null;

function context(): AudioContext {
  sharedContext ??= new AudioContext();
  if (sharedContext.state === "suspended") {
    void sharedContext.resume();
  }
  return sharedContext;
}

/** One ring burst: 400 Hz carrier, 25 Hz amplitude modulation (Indian ringback). */
function scheduleBurst(ctx: AudioContext, out: AudioNode, start: number, length: number) {
  const carrier = ctx.createOscillator();
  carrier.frequency.value = 400;
  const modulator = ctx.createOscillator();
  modulator.frequency.value = 25;
  const modDepth = ctx.createGain();
  modDepth.gain.value = 0.5;
  const envelope = ctx.createGain();
  envelope.gain.setValueAtTime(0, start);
  envelope.gain.linearRampToValueAtTime(0.5, start + 0.02);
  envelope.gain.setValueAtTime(0.5, start + length - 0.03);
  envelope.gain.linearRampToValueAtTime(0, start + length);

  modulator.connect(modDepth);
  modDepth.connect(envelope.gain);
  carrier.connect(envelope);
  envelope.connect(out);

  carrier.start(start);
  modulator.start(start);
  carrier.stop(start + length);
  modulator.stop(start + length);
}

/**
 * Plays ringback until the returned stop function runs.
 * Cadence: 0.4 s on, 0.2 s off, 0.4 s on, 2.0 s off.
 */
export function startRingback(volume = 0.12): () => void {
  const ctx = context();
  const out = ctx.createGain();
  out.gain.value = volume;
  out.connect(ctx.destination);

  const cycle = 3;
  let nextCycle = ctx.currentTime + 0.05;
  const scheduleAhead = () => {
    while (nextCycle < ctx.currentTime + cycle) {
      scheduleBurst(ctx, out, nextCycle, 0.4);
      scheduleBurst(ctx, out, nextCycle + 0.6, 0.4);
      nextCycle += cycle;
    }
  };
  scheduleAhead();
  const timer = window.setInterval(scheduleAhead, 500);

  return () => {
    window.clearInterval(timer);
    out.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
    window.setTimeout(() => out.disconnect(), 200);
  };
}

/** Short falling double beep when the line drops. */
export function playHangupTone(volume = 0.1): void {
  const ctx = context();
  const now = ctx.currentTime;
  for (const [offset, frequency] of [
    [0, 620],
    [0.16, 480],
  ] as const) {
    const osc = ctx.createOscillator();
    osc.frequency.value = frequency;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now + offset);
    gain.gain.linearRampToValueAtTime(volume, now + offset + 0.01);
    gain.gain.setValueAtTime(volume, now + offset + 0.11);
    gain.gain.linearRampToValueAtTime(0, now + offset + 0.13);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + offset);
    osc.stop(now + offset + 0.14);
  }
}
