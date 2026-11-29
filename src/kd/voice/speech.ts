// Text and audio for voice mode: what the voice reads, cut into sentences as the answer streams; the shopper's clip
// as WAV; what Whisper heard without what it makes up. Used by VoiceMode and the /api/voice routes.

// What the voice reads: a laptop's name for its code ([l:3|Lenovo Legion 5]), nothing else in brackets (follow-ups,
// a bare code), lari for ₾, no markdown.
export const speakable = (s: string) =>
  s
    .replace(/\[l:\d+\|([^\]]*)\]/g, "$1")
    .replace(/\s*\[[^\]]*\]?/g, "")
    .replace(/\s*₾/g, " lari")
    .replace(/[*#_`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
// For the history: the plain code, as the text chat writes it, and no voice-only markers ([ask:use], [end]).
export const plainCodes = (s: string) =>
  s
    .replace(/\[l:(\d+)\|[^\]]*\]/g, "[l:$1]")
    .replace(/\s*\[(?:ask:\w+|end)\]/g, "")
    .trim();
// The follow-ups the model offers last, [f:a|b|c], as buttons.
export const followUps = (s: string) =>
  (s.match(/\[f:([^\]]*)\]?\s*$/)?.[1] ?? "").split("|").map((p) => p.trim()).filter((p) => p && p.length <= 40).slice(0, 3);

// Whole sentences off the front of a streaming answer; the unfinished rest stays.
export const sentences = (buf: string): [string[], string] => {
  const out: string[] = [];
  let m: RegExpMatchArray | null;
  while ((m = buf.match(/^([\s\S]*?[.!?])\s+/))) {
    out.push(m[1].trim());
    buf = buf.slice(m[0].length);
  }
  return [out, buf];
};

// Groq's voice reads 200 characters at most: a longer sentence goes in pieces, cut at a comma, else a space.
export const VOICE_MAX = 180; // under 200: "₾" becomes " lari"
export const fit = (s: string, max = VOICE_MAX): string[] => {
  const out: string[] = [];
  while (s.length > max) {
    const head = s.slice(0, max);
    const at = head.lastIndexOf(", ") > max / 3 ? head.lastIndexOf(", ") + 1 : head.lastIndexOf(" ") > 0 ? head.lastIndexOf(" ") : max;
    out.push(s.slice(0, at).trim());
    s = s.slice(at).trim();
  }
  if (s) out.push(s);
  return out;
};

// Mono float samples (the VAD's clip, 16 kHz) → 16-bit WAV for Whisper.
export function wav(samples: Float32Array, rate = 16_000): Blob {
  const v = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, 36 + samples.length * 2, true);
  str(8, "WAVEfmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, samples.length * 2, true);
  samples.forEach((x, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 0x7fff, true));
  return new Blob([v], { type: "audio/wav" });
}

// What Whisper heard, without what it makes up on near-silence (from fantastika's round-voice.ts): segments it scores
// as no speech, the usual phantoms ("Thank you."), and its own prompt read back.
export type Segment = { text: string; no_speech_prob: number; avg_logprob: number };
const PHANTOMS = /^(thank you( (so much|very much))?|thanks( for watching)?|you|bye|so|\.+|,+)[.!?]*$/i;
const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export const heard = (segments: Segment[], prompt: string) =>
  segments
    .filter((g) => {
      if ((g.no_speech_prob > 0.6 && g.avg_logprob < -0.7) || g.no_speech_prob >= 0.9) return false;
      const w = plain(g.text);
      return !!w && !(w.length >= 12 && plain(prompt).includes(w)) && !PHANTOMS.test(g.text.trim());
    })
    .map((g) => g.text.trim())
    .join(" ")
    .trim();
