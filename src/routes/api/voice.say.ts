// Voice mode, text to speech. POST {text} (one sentence, ≤200 characters: Groq's limit) → audio/wav, streamed through.
// Groq Orpheus. 400 bad text, 403 cross-site, 429 slow down, 503 off. Nothing is stored or logged here.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { enabled, limited } from "@/server/chat/chat.server";
import { voiceOn } from "@/server/voice.server";

// Orpheus English voices: autumn, diana, hannah, austin, daniel, troy.
const VOICE = "daniel";
const Body = z.object({ text: z.string().trim().min(1).max(200) });

export const Route = createFileRoute("/api/voice/say")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (request.headers.get("sec-fetch-site") !== "same-origin") return new Response(null, { status: 403 });
        if (limited(`voice:${request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local"}`, Date.now(), 40)) return new Response(null, { status: 429 });
        const key = process.env.GROQ_API_KEY;
        if (!enabled() || !key || !(await voiceOn())) return new Response(null, { status: 503 }); // off: the admin's Groq voice switch (the browser speaks instead)
        const body = Body.safeParse(await request.json().catch(() => null));
        if (!body.success) return new Response(null, { status: 400 });

        const res = await fetch("https://api.groq.com/openai/v1/audio/speech", {
          method: "POST",
          headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
          body: JSON.stringify({ model: "canopylabs/orpheus-v1-english", voice: VOICE, input: body.data.text, response_format: "wav" }),
          signal: request.signal,
        }).catch(() => null);
        if (!res?.ok || !res.body) {
          res?.body?.cancel().catch(() => {});
          return new Response(null, { status: res?.status === 429 ? 429 : 503 });
        }
        return new Response(res.body, { headers: { "content-type": "audio/wav", "cache-control": "no-store" } });
      },
    },
  },
});
