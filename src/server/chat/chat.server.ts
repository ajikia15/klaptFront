// The shop's AI chat, ported from norchi's Liberta (app/lib/liberta): input validation, the stock list, the
// Anthropic request, card codes, and the provider seam. Same env vars as Liberta. No DB writes here (log.server.ts).
import { z } from "zod";
import { all, one, toLaptop } from "../db.server.ts";
import type { LaptopT } from "@/interfaces/laptopT";
import { PROMPT } from "./prompt.ts";

export const TURNS = 10; // user turns per chat; a new chat starts fresh
export const MAX = 500; // characters in a new message

export const enabled = () => process.env.LIBERTA_ENABLED !== "0";

const Msg = z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(4000) });
export const Body = z.object({
  messages: z
    .array(Msg)
    .min(1)
    .max(TURNS * 2 - 1)
    .refine((m) => m.every((x, i) => x.role === (i % 2 ? "assistant" : "user")), "roles must alternate, user first")
    .refine((m) => m[m.length - 1].content.length <= MAX, "message too long"),
  // Ids only: the server loads the text, so nobody can plant a fake page.
  context: z.object({ type: z.literal("laptop"), id: z.number().int().positive() }).optional(),
  cid: z.string().uuid().optional(), // random per conversation (log.server.ts)
  did: z.string().uuid().optional(), // random per browser
  voice: z.boolean().optional(), // spoken answers (VOICE below)
});
export type Turn = z.infer<typeof Msg>;
export type Context = NonNullable<z.infer<typeof Body>["context"]>;

export const OOPS = "Something broke. Try again in a minute.";
export const NOPE = "I can't help with that one. Ask me anything about laptops.";
export const SLOW = "Slow down a little, try again in a minute.";

// ponytail: the whole stock goes in the prompt. Fine to ~100 laptops (~10K tokens, cached); past that, give
// the model a search tool over laptops.server.ts searchLaptops instead.
const forSale = async () => (await all(`SELECT * FROM laptop WHERE status = 'approved' AND stockStatus != 'sold' ORDER BY id`)).map(toLaptop);

export const line = (l: LaptopT) =>
  [
    `[l:${l.id}] ${l.title}, ${l.price} ₾, ${l.stockStatus}, condition: ${l.condition}${l.isCertified ? ", certified" : ""}.`,
    `${l.processorBrand} ${l.processorModel} (${l.cores} cores, ${l.threads} threads); ${l.gpuBrand} ${l.gpuModel}${l.vram ? ` ${l.vram}` : ""} (${l.graphicsType.toLowerCase()});`,
    `${l.ram} ${l.ramType} RAM; ${l.storageCapacity} ${l.storageType}; ${l.screenSize} ${l.screenResolution} ${l.refreshRate}${l.weight ? `; ${l.weight}` : ""}${l.backlightType ? `; keyboard: ${l.backlightType}` : ""}; year ${l.year}.`,
    l.tag?.length ? `Tags: ${l.tag.join(", ")}.` : "",
    l.description?.en ? `Notes: ${l.description.en}` : "",
  ]
    .filter(Boolean)
    .join(" ");

// Where the user is, from ids only.
export const pageFor = async (ctx?: Context) => {
  if (!ctx) return "No particular page.";
  const row = await one("SELECT * FROM laptop WHERE id = ?", ctx.id);
  const l = row && toLaptop(row);
  if (!l || (row.status as string) !== "approved") return "No particular page.";
  return l.stockStatus === "sold"
    ? `On the page of a laptop that is already sold: ${l.title}. Don't show it as a card; offer something similar from the stock.`
    : `On the page of [l:${l.id}] ${l.title}. "This laptop" means this one.`;
};

// What the voice calls each laptop: the brand and the fewest model words that tell it apart from the rest of the
// stock, at least up to the first word with a digit ("MSI GF63", "Lenovo Legion Slim 5 16"). Two of the same model add
// what the title says next ("Acer Nitro 5 2022"). No model on the listing: the title.
export const spokenNames = (ls: Pick<LaptopT, "id" | "title" | "brand" | "model">[]) => {
  const words = (s: string) => s.split(/\s+/).filter(Boolean);
  const ms = ls.map((l) => words(l.model ?? ""));
  return new Map(
    ls.map((l, i) => {
      const own = ms[i];
      if (!own.length) return [l.id, l.title];
      const head = (w: string[], k: number) => w.slice(0, k).join(" ");
      const digit = own.findIndex((w) => /\d/.test(w));
      let k = 1;
      while (k < own.length && (k <= digit || ms.some((o, j) => j !== i && head(o, k) === head(own, k)))) k++;
      const name = [l.brand, ...own.slice(0, k)].join(" ");
      if (!ms.some((o, j) => j !== i && o.join(" ") === own.join(" "))) return [l.id, name];
      const rest = l.title.startsWith(name) ? words(l.title.slice(name.length).replace(/[()]/g, "")).slice(0, 3) : [];
      return [l.id, rest.length ? `${name} ${rest.join(" ")}` : l.title];
    }),
  );
};

// Voice mode: the answer is read out by the browser's voice. Goes after the cached prefix, like the page.
export const VOICE = `# Voice mode
The user is talking to you out loud and hears your answer read by a voice. These rules override "Showing a laptop" and "Format" above.
- Talk like a shop assistant in a conversation: one or two short sentences, about 35 words at most. Open with a short sentence of a few words, so the voice can start at once.
- At most one question, at the end.
- Spoken words only: no lists, no markdown, no emoji. Keep the follow-up line [f:...] as usual: it shows as buttons and is never read out. Say prices as "2,500 lari". Say specs the way people say them: "16 gigs of RAM", "an RTX 4060".
- To name a laptop from the stock, write only its code where its name would go, as in text: "The [l:3] is the lighter one." The voice reads a short name for it and the screen shows its card. Never say a laptop's name or model yourself, and don't follow the code with its specs: name a spec only when it's the reason it fits. At most 2 laptops per answer.
- A downside comes once: the first time you recommend a laptop, and only if it matters for what they told you. Never repeat a downside already said in this conversation, and don't end every answer with one.
- The user's words come from speech recognition and can be wrong: read them generously. If you can't tell what they meant, ask them to say it again.
- When you ask what they'll mostly use the laptop for, end that question with [ask:use]; when you ask how much they want to spend, end it with [ask:budget]. The screen shows tap answers for these; they're never read out. Ask one of them at a time. Their tapped answers come back like "Gaming" or "Up to 2,000 ₾".
- When the user says goodbye or that they're done, say a short goodbye in one sentence and end with [end], with no follow-up line. The voice stops after it.`;

// Requests that must answer fast (voice): Gemini thinks at "minimal" (~400 ms sooner to the first word).
export const QUICK = new WeakSet<object>();

export const buildRequest = async (messages: Turn[], page: string) => {
  const stock = await forSale();
  const req = {
    model: "claude-haiku-5-5",
    max_tokens: 600,
    stream: true,
    // Haiku 5.5: thinking off is allowed at effort ≤ high. No temperature: any value 400s on 2026-10-21.
    thinking: { type: "disabled" },
    output_config: { effort: "medium" },
    system: [
      // Rules + stock: byte-identical until a listing changes, so one cache entry serves every chat.
      { type: "text", text: `${PROMPT}\n\n# Stock\n${stock.map(line).join("\n") || "Nothing for sale right now."}`, cache_control: { type: "ephemeral", ttl: "1h" } },
      // After the breakpoint: per-page text never breaks the cached prefix.
      { type: "text", text: `# Where the user is\n${page}` },
    ],
    // User text can't fake a tag.
    messages: messages.map((m) => ({ role: m.role, content: m.role === "user" ? m.content.replace(/</g, "‹") : m.content })),
  };
  ALLOWED.set(req, spokenNames(stock));
  return req;
};
export type ChatRequest = Awaited<ReturnType<typeof buildRequest>>;
const ALLOWED = new WeakMap<object, Map<number, string>>(); // id → spoken name, the laptops for sale

// Card codes: the model writes [l:ID]; only laptops for sale reach the reader, at most 3 different ones (a repeat stays:
// it shows as the name again, the page draws one card per laptop). Look-alikes
// ([L: 3], [l:3 ]) are normalised. A code split across chunks is held back until it closes.
// `voice`: the code carries the laptop's spoken name, [l:3|Lenovo Legion 5], for the voice to read.
export const vetCodes = (req: object, max = 3, voice = false) => {
  const ok = ALLOWED.get(req) ?? new Map<number, string>();
  const seen = new Set<number>();
  const fix = (s: string) =>
    s.replace(/\[\s*l\s*:\s*(\d+)\s*\]/gi, (_, d: string) => {
      const id = Number(d);
      if (!ok.has(id) || (!seen.has(id) && seen.size >= max)) return "";
      seen.add(id);
      return voice ? `[l:${id}|${ok.get(id)!.replace(/[[\]|]/g, "")}]` : `[l:${id}]`;
    });
  let held = "";
  return new TransformStream<string, string>({
    transform(chunk, out) {
      held += chunk;
      const i = held.lastIndexOf("[");
      const open = i >= 0 && !held.includes("]", i) && held.length - i < 16;
      const ready = open ? held.slice(0, i) : held;
      held = open ? held.slice(i) : "";
      if (ready) out.enqueue(fix(ready));
    },
    flush(out) {
      if (held) out.enqueue(fix(held));
    },
  });
};
export const cards = (s: string) => [...s.matchAll(/\[l:(\d+)\]/g)].map((m) => Number(m[1]));

// The seam: text chunks, or a status for the route (429 slow down, 503 off / no credit).
export type Answer = (req: ChatRequest, signal: AbortSignal) => Promise<ReadableStream<string> | 429 | 503>;

// Per-turn numbers for the log, content-free: tokens (input, output, cache read, cache write), stop reason,
// the provider error class, a retry, which provider answered.
export type Meter = { in?: number; out?: number; cr?: number; cw?: number; stop?: string; err?: string; retry?: string; via?: string };
const METER = new WeakMap<object, Meter>();
export const track = (req: object) => {
  const m: Meter = {};
  METER.set(req, m);
  return m;
};
export const meterOf = (req: object) => METER.get(req) ?? track(req);
type Usage = { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number };
export type StreamEvent = {
  type: string;
  message?: { usage?: Usage };
  usage?: Usage;
  delta?: { type?: string; text?: string; stop_reason?: string };
  error?: { type?: string };
};
// One raw stream event: the API's SSE, or the same event inside the CLI's stream_event.
export const meter = (m: Meter, e: StreamEvent) => {
  const u = e.type === "message_start" ? e.message?.usage : e.type === "message_delta" ? e.usage : undefined;
  if (u) {
    m.in = u.input_tokens ?? m.in;
    m.out = u.output_tokens ?? m.out;
    m.cr = u.cache_read_input_tokens ?? m.cr;
    m.cw = u.cache_creation_input_tokens ?? m.cw;
  }
  if (e.delta?.stop_reason) m.stop = e.delta.stop_reason;
  if (e.type === "error") m.err = `stream:${e.error?.type ?? "unknown"}`;
};
export const errClass = (status?: number) =>
  !status ? "net" : status === 429 ? "rate" : status >= 500 ? `down:${status}` : [400, 404, 413, 422].includes(status) ? `request:${status}` : [401, 402, 403].includes(status) ? `account:${status}` : `http:${status}`;

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((done) => {
    const t = setTimeout(done, ms);
    signal.addEventListener("abort", () => (clearTimeout(t), done()), { once: true });
  });

export const anthropic: Answer = async (req, signal) => {
  const m = track(req);
  const send = () =>
    fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": process.env.ANTHROPIC_API_KEY!, "anthropic-version": "2026-10-21" },
      body: JSON.stringify(req),
      signal,
    }).then(
      (r) => {
        if (!r.ok) r.body?.cancel().catch(() => {});
        return r;
      },
      () => null,
    );
  let res = await send();
  // One retry when nothing streamed yet and the fault is theirs or the line's. Never on 429.
  if (!res?.ok && (!res?.status || res.status >= 500) && !signal.aborted) {
    m.retry = errClass(res?.status);
    await sleep(200 + Math.random() * 800, signal);
    if (!signal.aborted) res = await send();
  }
  if (!res?.ok || !res.body) {
    m.err = signal.aborted ? "aborted" : errClass(res?.status);
    return res?.status === 429 ? 429 : 503;
  }
  let buf = "";
  return res.body.pipeThrough(new TextDecoderStream()).pipeThrough(
    new TransformStream<string, string>({
      transform(chunk, out) {
        const lines = (buf += chunk).split("\n");
        buf = lines.pop()!;
        for (const l of lines) {
          if (!l.startsWith("data:")) continue;
          let e: StreamEvent;
          try {
            e = JSON.parse(l.slice(5));
          } catch {
            continue;
          }
          meter(m, e);
          if (e.type === "content_block_delta" && e.delta?.type === "text_delta") out.enqueue(e.delta.text!);
          else if (e.type === "message_delta" && e.delta?.stop_reason === "refusal") out.enqueue(NOPE);
          else if (e.type === "error") out.enqueue(`\n\n${OOPS}`);
        }
      },
    }),
  );
};

// No provider: word by word, so streaming, stop and cards can be tried. "/429" or "/503" returns that status.
export const mock: Answer = async (req, signal) => {
  const q = req.messages[req.messages.length - 1].content;
  if (q === "/429") return 429;
  if (q === "/503") return 503;
  const first = [...(ALLOWED.get(req)?.keys() ?? [])][0];
  const words = `This is the demo answer, no AI is connected. Here's one we have: ${first ? `[l:${first}]` : "nothing, the shop is empty."}`.split(/(?<= )/);
  let i = 0;
  return new ReadableStream<string>({
    async pull(out) {
      await sleep(30 + Math.random() * 60, signal);
      if (signal.aborted || i === words.length) return out.close();
      out.enqueue(words[i++]);
    },
  });
};

// Who answers (Liberta's order). Hosted (RENDER, VERCEL, NETLIFY or AWS_LAMBDA_FUNCTION_NAME set): Vertex, then AI Studio, then Haiku, by which keys
// are set. Local: the owner's own Claude Code login, never the API keys; LIBERTA_PROVIDER=mock for the demo,
// =gemini to try Gemini locally (spends real credit, falls back to the mock).
export async function provider(): Promise<{ answer: Answer; mode: string }> {
  const env = process.env;
  // Netlify sets NETLIFY at build time only; a running function has AWS_LAMBDA_FUNCTION_NAME instead.
  const hosted = !!(env.RENDER || env.VERCEL || env.NETLIFY || env.AWS_LAMBDA_FUNCTION_NAME);
  if (!hosted && !["mock", "gemini"].includes(env.LIBERTA_PROVIDER ?? "")) {
    return { answer: (await import("./claude-code.ts")).claudeCode, mode: "claude-code" };
  }
  const { gemini, vertex, orElse } = await import("./gemini.ts");
  const remote = hosted || env.LIBERTA_PROVIDER === "gemini";
  const live = hosted && !!env.ANTHROPIC_API_KEY;
  let answer: Answer = live ? anthropic : mock;
  let name = live ? "haiku" : "mock";
  if (remote && env.GEMINI_API_KEY) [answer, name] = [orElse(gemini, answer, ["gemini", name]), "gemini"];
  if (remote && env.VERTEX_API_KEY) answer = orElse(vertex, answer, ["vertex", name]);
  // Which one actually answered is the log's `via`.
  return { answer, mode: hosted ? "hosted" : env.LIBERTA_PROVIDER! };
}

// Per-IP limit. ponytail: in memory, right for Render's single instance; several instances need a shared store.
const hits = new Map<string, number[]>();
export const limited = (ip: string, now = Date.now(), max = 8, windowMs = 60_000) => {
  const h = (hits.get(ip) ?? []).filter((t) => now - t < windowMs);
  h.push(now);
  if (hits.size > 10_000) hits.clear();
  hits.set(ip, h);
  return h.length > max;
};

// Stored chats keep no emails or phone numbers.
export const mask = (s: string) =>
  s.replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[email]").replace(/(?<!\d)\+?\d(?:[\s().-]{0,2}\d){7,14}(?!\d)/g, "[phone]");
