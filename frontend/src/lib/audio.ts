/**
 * Raw PCM audio helpers for the WebSocket relay transport.
 * Capture: 16 kHz mono Int16 PCM. Playback: 24 kHz mono Int16 PCM (Gemini Live output).
 */

function float32ToInt16Pcm(samples: Float32Array): ArrayBuffer {
  const buffer = new ArrayBuffer(samples.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }
  return buffer;
}

function base64ToInt16(base64: string): Int16Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Int16Array(bytes.buffer);
}

export function createAnalyser(context: AudioContext): AnalyserNode {
  const analyser = context.createAnalyser();
  analyser.fftSize = 512;
  analyser.smoothingTimeConstant = 0.8;
  return analyser;
}

export class PcmAudioRecorder {
  private context: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private processor: ScriptProcessorNode | null = null;
  private enabled = true;
  analyser: AnalyserNode | null = null;

  async start(onPcmChunk: (chunk: ArrayBuffer) => void): Promise<void> {
    if (this.context) {
      return;
    }

    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        sampleRate: 16000,
        echoCancellation: true,
        noiseSuppression: true,
      },
    });

    this.context = new AudioContext({ sampleRate: 16000 });
    this.source = this.context.createMediaStreamSource(this.stream);
    this.analyser = createAnalyser(this.context);
    this.processor = this.context.createScriptProcessor(2048, 1, 1);

    this.processor.onaudioprocess = (event: AudioProcessingEvent) => {
      if (!this.enabled) {
        return;
      }
      onPcmChunk(float32ToInt16Pcm(event.inputBuffer.getChannelData(0)));
    };

    this.source.connect(this.analyser);
    this.source.connect(this.processor);
    this.processor.connect(this.context.destination);
  }

  /** Muting keeps the mic open but stops sending frames, like a phone's mute key. */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    for (const track of this.stream?.getAudioTracks() ?? []) {
      track.enabled = enabled;
    }
  }

  async stop(): Promise<void> {
    if (this.processor) {
      this.processor.disconnect();
      this.processor.onaudioprocess = null;
      this.processor = null;
    }
    this.source?.disconnect();
    this.source = null;
    this.analyser = null;
    for (const track of this.stream?.getTracks() ?? []) {
      track.stop();
    }
    this.stream = null;
    if (this.context) {
      await this.context.close();
      this.context = null;
    }
  }
}

export class PcmAudioPlayer {
  private readonly context: AudioContext;
  private readonly output: GainNode;
  private nextStartTime = 0;
  private activeSources = new Set<AudioBufferSourceNode>();
  private readonly sampleRate: number;
  readonly analyser: AnalyserNode;

  constructor(sampleRate = 24000) {
    this.sampleRate = sampleRate;
    this.context = new AudioContext({ sampleRate });
    this.analyser = createAnalyser(this.context);
    this.output = this.context.createGain();
    this.analyser.connect(this.output);
    this.output.connect(this.context.destination);
  }

  enqueueBase64Pcm(base64: string): void {
    const ctx = this.context;
    if (ctx.state === "suspended") {
      void ctx.resume();
    }
    const pcm = base64ToInt16(base64);
    if (pcm.length === 0) {
      return;
    }

    const audioBuffer = ctx.createBuffer(1, pcm.length, this.sampleRate);
    const channelData = audioBuffer.getChannelData(0);
    for (let i = 0; i < pcm.length; i += 1) {
      channelData[i] = pcm[i] / 0x8000;
    }

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(this.analyser);

    const startAt = Math.max(ctx.currentTime, this.nextStartTime);
    source.start(startAt);
    this.nextStartTime = startAt + audioBuffer.duration;

    this.activeSources.add(source);
    source.onended = () => {
      this.activeSources.delete(source);
    };
  }

  setMuted(muted: boolean): void {
    this.output.gain.setTargetAtTime(muted ? 0 : 1, this.context.currentTime, 0.015);
  }

  /** Milliseconds of queued audio still scheduled to play out. */
  getRemainingPlaybackMs(): number {
    return Math.max(0, (this.nextStartTime - this.context.currentTime) * 1000);
  }

  /** Barge-in: drop everything queued so the caller is heard immediately. */
  interrupt(): void {
    for (const source of this.activeSources) {
      try {
        source.stop();
      } catch {
        // Source may have already finished.
      }
    }
    this.activeSources.clear();
    this.nextStartTime = this.context.currentTime;
  }

  async close(): Promise<void> {
    this.interrupt();
    await this.context.close();
  }
}
