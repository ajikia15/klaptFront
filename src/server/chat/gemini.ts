// Gemini as the answerer (from Liberta). The request stays the Anthropic body buildRequest makes; this only
// translates it. Two doors to the same models: Vertex (VERTEX_API_KEY, Google Cloud billing) first, then
// AI Studio (GEMINI_API_KEY). orElse falls through to the next when one fails before any text.
import { NOPE, OOPS, QUICK, meter, meterOf, track, type Answer, type ChatRequest } from "./chat.server.ts";

const MODEL = process.env.LIBERTA_GEMINI_MODEL ?? "gemini-3.1-flash-lite";
const BLOCKED = /SAFETY|PROHIBITED|BLOCKLIST|SPII|RECITATION/;

const body = (req: ChatRequest) => ({
  // Same text, same order, every chat: Gemini's implicit cache picks up the shared prefix by itself.
  systemInstruction: { parts: [{ text: req.system.map((b) => b.text).join("\n\n") }] },
  contents: req.messages.map((m) => ({ role: m.role === "user" ? "user" : "model", parts: [{ text: m.content }] })),
  // ponytail: thinking tokens count against maxOutputTokens, so the cap is loose; the prompt sets the length.
  generationConfig: { maxOutputTokens: 4000, thinkingConfig: { thinkingLevel: QUICK.has(req) ? "minimal" : "low" } },
});

type Chunk = {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number; cachedContentTokenCount?: number };
  promptFeedback?: { blockReason?: string };
  error?: { status?: string };
};

const door = (base: string, key: () => string | undefined, tag: string): Answer => async (req, signal) => {
  const m = track(req);
  const res = await fetch(`${base}/${MODEL}:streamGenerateContent?alt=sse`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key()! },
    body: JSON.stringify(body(req)),
    signal,
  }).catch(() => null);
  if (!res?.ok || !res.body) {
    res?.body?.cancel().catch(() => {});
    m.err = signal.aborted ? "aborted" : `${tag}:${res?.status ?? "net"}`;
    return res?.status === 429 ? 429 : 503;
  }
  let buf = "", said = false;
  return res.body.pipeThrough(new TextDecoderStream()).pipeThrough(
    new TransformStream<string, string>({
      transform(chunk, out) {
        const lines = (buf += chunk).split("\n");
        buf = lines.pop()!;
        for (const l of lines) {
          if (!l.startsWith("data:")) continue;
          let e: Chunk;
          try {
            e = JSON.parse(l.slice(5));
          } catch {
            continue;
          }
          const u = e.usageMetadata;
          // Same meaning as Anthropic's counts: input without the cached part, output with the thinking.
          if (u) meter(m, { type: "message_delta", usage: { input_tokens: (u.promptTokenCount ?? 0) - (u.cachedContentTokenCount ?? 0), output_tokens: (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0), cache_read_input_tokens: u.cachedContentTokenCount ?? 0 } });
          const c = e.candidates?.[0];
          for (const p of c?.content?.parts ?? []) if (p.text && !p.thought) out.enqueue(p.text);
          const stop = c?.finishReason ?? e.promptFeedback?.blockReason;
          if (stop) {
            m.stop = stop === "STOP" ? "end_turn" : stop === "MAX_TOKENS" ? "max_tokens" : BLOCKED.test(stop) ? "refusal" : stop.toLowerCase();
            if (m.stop === "refusal" && !said) {
              said = true;
              out.enqueue(NOPE);
            }
          }
          if (e.error) {
            m.err = `stream:${e.error.status ?? "unknown"}`;
            out.enqueue(`\n\n${OOPS}`);
          }
        }
      },
    }),
  );
};

export const gemini = door("https://generativelanguage.googleapis.com/v1beta/models", () => process.env.GEMINI_API_KEY, "gemini");
export const vertex = door("https://aiplatform.googleapis.com/v1/publishers/google/models", () => process.env.VERTEX_API_KEY, "vertex");

// First answerer, else the second, only when the first fails before any text (429/503).
export const orElse = (first: Answer, second: Answer, names: [string, string]): Answer => async (req, signal) => {
  const out = await first(req, signal);
  if (typeof out !== "number" || signal.aborted) return (meterOf(req).via = names[0]), out;
  const why = meterOf(req).err;
  const next = await second(req, signal);
  const m = meterOf(req);
  Object.assign(m, { via: m.via ?? names[1], retry: [why, m.retry].filter(Boolean).join(",") });
  return next;
};
