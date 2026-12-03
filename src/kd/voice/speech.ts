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

// A voice session's log (VoiceMode → /api/voice/log), `t` ms since voice mode opened. A screen line is what the screen
// showed from then on; the rest is what happened: heard (Whisper's words, "" for noise), tap (tapped or typed),
// cut (the shopper talked over Kaido), timing (ms to text, first word, first sound, total), error.
export type Screen = { phase: string; line: string; cards: number[]; guide: string | null; compare: [number, number] | null; pills: string[] };
export type Note =
  | ({ k: "screen" } & Screen)
  | { k: "drop"; db: number; room: number } // a sound not clearly louder than the room: not sent to Whisper
  | { k: "heard" | "tap"; text: string }
  | { k: "cut" }
  | { k: "timing"; stt: number; llm: number; tts: number; gen: number; total: number }
  | { k: "error"; why: string };
export type Ev = Note & { t: number };
// The browser id (localStorage "chat-device") scripts/voice-test.mjs runs as: its chats and sessions read as tests.
export const TESTER = "7e57e57e-7e57-4e57-8e57-7e57e57e57e5";

// The replay's screens: a quiet stretch longer than GAP is cut to GAP (norchi's admin replay does the same).
export const GAP = 2500;
export const screens = (ev: Ev[]) => {
  let cut = 0;
  let prev = 0;
  return ev.flatMap((e) => {
    if (e.k !== "screen") return [];
    cut += Math.max(0, e.t - prev - GAP);
    prev = e.t;
    return [{ ...e, t: e.t - cut }];
  });
};

// The log as lines to read (the admin page, scripts/chats.mjs): what happened, and only what changed on screen.
const clock = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;
export function transcript(ev: Ev[]) {
  const out: { at: string; who: string; text: string }[] = [];
  let said = "", cards = "", guide: string | null = null;
  for (const e of ev) {
    const at = (who: string, text: string) => out.push({ at: clock(e.t), who, text });
    if (e.k === "heard") at("Shopper said", e.text || "(nothing: noise)");
    else if (e.k === "tap") at("Shopper tapped", e.text);
    else if (e.k === "cut") at("", "Shopper talked over Kaido");
    else if (e.k === "error") at("Error", e.why);
    else if (e.k === "drop") at("", `Ignored a sound no louder than the room (${e.db} dB, room ${e.room} dB)`);
    else if (e.k === "timing") at("", `First sound ${e.total} ms after they stopped (to text ${e.stt}, first word ${e.llm}, voice ${e.tts})`);
    else if (e.k === "screen") {
      if (e.phase === "talking" && e.line && e.line !== said) at("Kaido", (said = e.line));
      if (e.phase === "paused" || e.phase === "error") at("", e.line);
      const c = e.cards.join(", ");
      if (c && c !== cards) at("Cards", e.cards.map((id) => `#${id}`).join(", "));
      cards = c;
      if (e.guide && e.guide !== guide) at("Card", e.guide);
      guide = e.guide;
    }
  }
  return out;
}

// Room loudness (owner 2026-12-03: in a loud room, music was answered instead of him). The shopper talks into the
// phone, so their voice reaches the mic far louder than music or a TV across the room. A turn counts only when it is
// clearly louder than the room's usual level. Levels are in dB of the mic signal (0 = full scale).
export const frameDb = (f: Float32Array) => {
  let s = 0;
  for (let i = 0; i < f.length; i++) s += f[i] * f[i];
  return 10 * Math.log10(s / Math.max(1, f.length) + 1e-12);
};
export const pct = (xs: number[], p: number) => {
  if (!xs.length) return -120;
  const a = [...xs].sort((x, y) => x - y);
  return a[Math.min(a.length - 1, Math.floor(p * a.length))];
};
// A clip's level: its loud frames (90th percentile), so pauses between words don't pull it down.
export const clipDb = (clip: Float32Array, size = 512) => {
  const ds: number[] = [];
  for (let i = 0; i + size <= clip.length; i += size) ds.push(frameDb(clip.subarray(i, i + size)));
  return pct(ds, 0.9);
};
// The room's usual level: the median of the last few seconds of frames, so steady music sets it and a short voice
// doesn't. ponytail: a plain median over a ring of frames; tune ROOM_FRAMES / the margin from the voice log's numbers.
export const roomDb = (recent: number[]) => pct(recent, 0.5);
