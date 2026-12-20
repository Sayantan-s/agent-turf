import type { Speaker, TransportEvents } from "./types";

/** The transcript-bearing subset of Gemini Live server events, shared by both transports. */
export interface TranscriptEvent {
  event_type: string;
  transcript_id?: string;
  source?: string;
  text?: string;
  transcription_type?: string;
}

const toSpeaker = (source: string | undefined): Speaker =>
  source === "user" ? "caller" : "agent";

/**
 * Turns `output.transcript.*` events into turn deltas. Interim hypotheses are
 * skipped so captions never rewrite themselves mid-sentence.
 * Returns true when the event was a transcript event.
 */
export function createTranscriptRouter(events: TransportEvents) {
  const speakers = new Map<string, Speaker>();
  let fallbackSeq = 0;
  let fallbackId: string | null = null;

  const resolveId = (event: TranscriptEvent) => {
    if (event.transcript_id) return event.transcript_id;
    fallbackId ??= `t-${(fallbackSeq += 1)}`;
    return fallbackId;
  };

  return (event: TranscriptEvent): boolean => {
    switch (event.event_type) {
      case "output.transcript.start": {
        speakers.set(resolveId(event), toSpeaker(event.source));
        return true;
      }
      case "output.transcript.delta": {
        if (event.transcription_type === "interim" || !event.text) return true;
        const id = resolveId(event);
        const speaker = speakers.get(id) ?? toSpeaker(event.source);
        speakers.set(id, speaker);
        events.onTranscriptDelta(id, speaker, event.text);
        return true;
      }
      case "output.transcript.stop": {
        const id = resolveId(event);
        const speaker = speakers.get(id) ?? toSpeaker(event.source);
        speakers.delete(id);
        if (!event.transcript_id) fallbackId = null;
        events.onTranscriptEnd(id, speaker);
        return true;
      }
      default:
        return false;
    }
  };
}
