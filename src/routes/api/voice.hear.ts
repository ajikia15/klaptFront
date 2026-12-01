// Voice mode, speech to text. POST a 16 kHz mono WAV (the browser's VAD clip, audio/wav body) → {text}; text is ""
// when Whisper heard nothing real. Groq Whisper turbo, English. 400 bad clip, 403 cross-site, 429 slow down, 503 off.
// Audio and text are never stored or logged here.
import { createFileRoute } from "@tanstack/react-router";
import { enabled, limited } from "@/server/chat/chat.server";
import { voiceOn } from "@/server/voice.server";
import { heard, type Segment } from "@/kd/voice/speech";

// Whisper reads its prompt as the words just before the clip, so shop words come back spelled right.
const PROMPT = "Kaido, a laptop shop. ThinkPad, Legion, Nitro, ROG, Victus, RTX 4060, 16 gigs of RAM, SSD, 2,500 lari.";
const MAX = 2_000_000; // ~60 s at 16 kHz, 16-bit

export const Route = createFileRoute("/api/voice/hear")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (request.headers.get("sec-fetch-site") !== "same-origin") return new Response(null, { status: 403 });
        // Own bucket, higher than the chat's: a voice turn is one clip and a few spoken sentences.
        if (limited(`voice:${request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local"}`, Date.now(), 40)) return new Response(null, { status: 429 });
        const key = process.env.GROQ_API_KEY;
        if (!enabled() || !key || !(await voiceOn())) return new Response(null, { status: 503 }); // off: the admin's voice switch
        const clip = await request.arrayBuffer();
        if (clip.byteLength < 1_000 || clip.byteLength > MAX) return new Response(null, { status: 400 });

        const form = new FormData();
        form.append("file", new Blob([clip], { type: "audio/wav" }), "turn.wav");
        form.append("model", "whisper-large-v3-turbo");
        form.append("language", "en");
        form.append("temperature", "0");
        form.append("response_format", "verbose_json");
        form.append("prompt", PROMPT);
        const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
          method: "POST",
          headers: { authorization: `Bearer ${key}` },
          body: form,
          signal: request.signal,
        }).catch(() => null);
        if (!res?.ok) return new Response(null, { status: res?.status === 429 ? 429 : 503 });
        const r = (await res.json()) as { text?: string; segments?: Segment[] };
        return Response.json({ text: heard(r.segments ?? [{ text: r.text ?? "", no_speech_prob: 0, avg_logprob: 0 }], PROMPT) });
      },
    },
  },
});
