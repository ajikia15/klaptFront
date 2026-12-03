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

// What the voice calls a laptop (owner, 2026-12-01: say as little of the name as possible). `others`: the laptops in
// play (on screen, on the page, named by the shopper, in this sentence or earlier in this answer). No other of its
// brand: the brand alone ("the Asus"). Otherwise the fewest model words that tell it apart, never filler ("Asus TUF
// F15", not "Asus TUF Gaming F15"); a laptop already named in this answer with those first words leaves only what
// differs ("the F16"). Twins add what the title says next ("Acer Nitro 5 2022", then "the RTX 3070 Ti"). No model on
// the listing: the title.
// ponytail: lookahead is one sentence, so a sibling first named in a later sentence makes the earlier one just "the
// Asus"; hold the whole answer (~0.3 s more to the first word) if logs show that confuses people.
type Named = Pick<LaptopT, "id" | "title" | "brand" | "model">;
const FILLER = /^(gaming|laptop|notebook|thin)$/i;
const words = (s: string) => s.split(/\s+/).filter((w) => w && !FILLER.test(w));
const head = (w: string[], k: number) => w.slice(0, k).join(" ").toLowerCase();
export const spokenName = (l: Named, others: Named[], named = new Map<number, string>()): string => {
  let own = words(l.model ?? "");
  const rivals = others.filter((o) => o.id !== l.id && o.brand.toLowerCase() === l.brand.toLowerCase());
  if (!rivals.length) return l.brand;
  if (!own.length) return l.title;
  const ms = rivals.map((o) => words(o.model ?? ""));
  let k = 1;
  while (k < own.length && ms.some((o) => head(o, k) === head(own, k))) k++;
  if (ms.some((o) => head(o, 99) === head(own, 99))) {
    const title = words(l.title.replace(/[()]/g, ""));
    if (title[0]?.toLowerCase() === l.brand.toLowerCase()) title.shift();
    const rest = head(title, own.length) === head(own, 99) ? title.slice(own.length, own.length + 3) : [];
    if (!rest.length) return l.title;
    own = [...own, ...rest];
    k = own.length;
  }
  for (const o of rivals) {
    const theirs = words(o.model ?? "");
    let p = 0;
    while (p < k - 1 && head(theirs, p + 1) === head(own, p + 1)) p++;
    const said = named.get(o.id)?.toLowerCase();
    const tail = own.slice(p, k).join(" ");
    // "the 16" sounds like inches: the short form needs a letter.
    if (p && said?.startsWith(`${l.brand} ${head(own, p)}`.toLowerCase()) && /[a-z]/i.test(tail)) return tail;
  }
  return [l.brand, ...own.slice(0, k)].join(" ");
};

// Voice mode: the answer is read out by the browser's voice. Goes after the cached prefix, like the page.
export const VOICE = `# Voice mode
The user is talking to you out loud and hears your answer read by a voice. These rules override "Showing a laptop" and "Format" above.
- Talk like a shop assistant in a conversation: two or three short sentences, about 35 words at most.
- Your first sentence is 2 to 5 words and ends with a full stop, so the voice can start at once: "Good choice.", "Got it, gaming.", "Happy to help.", "Nice, Roblox it is." The reason and the details go in the next sentence, never in the first. Vary it; don't open every answer the same way.
- At most one question, at the end.
- Spoken words only: no lists, no markdown, no emoji. Keep the follow-up line [f:...] as usual: it shows as buttons and is never read out. Say prices as "2,500 lari". Say specs the way people say them: "16 gigs of RAM", "an RTX 4060".
- To name a laptop from the stock, write only its code where its name would go, as in text: "The [l:3] is the lighter one." The voice reads a short name for it and the screen shows its card. Never say a laptop's name or model yourself, and don't follow the code with its specs: name a spec only when it's the reason it fits. At most 2 laptops per answer. Once a laptop is named in an answer, call it "it" or "this one" after that, not by its code again.
- A downside comes once: the first time you recommend a laptop, and only if it matters for what they told you. Never repeat a downside already said in this conversation, and don't end every answer with one.
- The user's words come from speech recognition and can be wrong: read them generously. If you can't tell what they meant, ask them to say it again.
- The microphone hears everything near the phone. If what you heard doesn't fit the conversation at all (song lyrics, a TV, someone else talking to another person, a stray half sentence), don't answer it as the user: say only "Sorry, was that you?" with no follow-up line, and wait.
- The card markers work the same in voice: end your question with its marker ([ask:use], [ask:games], [ask:budget] and the rest above). The screen shows the card, the marker is never read out, and the sentence before it stays under 15 words.
- When the user says goodbye or that they're done, say a short goodbye in one sentence and end with [end], with no follow-up line. The voice stops after it.
- Before you answer: is your first sentence 5 words or fewer? If not, split it.`;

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
  // In play for the voice's names: the page's laptop, the cards on screen (the last answer that showed any), and the
  // laptops the shopper just named ("the Legion 5 or the 5 Pro?").
  const last = [...messages].reverse().find((m) => m.role === "assistant" && cards(m.content).length);
  const asked = ` ${words(messages[messages.length - 1].content.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ")).join(" ")} `;
  const named = stock.filter((l) => words(l.model ?? "").length && asked.includes(` ${head(words(l.model), 99)} `)).map((l) => l.id);
  ALLOWED.set(req, { stock: new Map(stock.map((l) => [l.id, l])), play: [...cards(page.match(/^On the page of \[l:\d+\]/)?.[0] ?? ""), ...(last ? cards(last.content) : []), ...named] });
  return req;
};
export type ChatRequest = Awaited<ReturnType<typeof buildRequest>>;
const ALLOWED = new WeakMap<object, { stock: Map<number, Named>; play: number[] }>(); // the laptops for sale, and those in play

// Card codes: the model writes [l:ID]; only laptops for sale reach the reader, at most 3 different ones (a repeat stays:
// it shows as the name again, the page draws one card per laptop). Look-alikes ([L: 3], [l:3 ], a name the model
// added itself, [l:3|Legion]) are normalised. A code split across chunks is held back until it closes.
// `voice`: the code carries the laptop's spoken name, [l:3|Lenovo Legion 5], for the voice to read (spokenName). Text
// is held to the end of each sentence (the voice reads whole sentences anyway), so a name knows its sentence's laptops.
export const vetCodes = (req: object, max = 3, voice = false) => {
  const { stock: ok, play } = ALLOWED.get(req) ?? { stock: new Map<number, Named>(), play: [] };
  const seen = new Set<number>();
  const named = new Map<number, string>(); // what the voice called each laptop in this answer
  const CODE = /\[\s*l\s*:\s*(\d+)\s*(?:\|[^\]\n]*)?\]/gi;
  const fix = (s: string) => {
    const here = [...s.matchAll(CODE)].map((m) => Number(m[1]));
    return s.replace(CODE, (_, d: string) => {
      const id = Number(d);
      if (!ok.has(id) || (!seen.has(id) && seen.size >= max)) return "";
      seen.add(id);
      if (!voice) return `[l:${id}]`;
      const others = [...new Set([...play, ...seen, ...here])].flatMap((x) => ok.get(x) ?? []);
      const name = spokenName(ok.get(id)!, others, named).replace(/[[\]|]/g, "");
      named.set(id, name);
      return `[l:${id}|${name}]`;
    });
  };
  let held = "";
  return new TransformStream<string, string>({
    transform(chunk, out) {
      held += chunk;
      const i = held.lastIndexOf("[");
      const open = i >= 0 && !held.includes("]", i) && held.length - i < 64;
      let at = open ? i : held.length;
      if (voice) at = Math.min(at, sentenceEnd(held.slice(0, at)));
      const ready = held.slice(0, at);
      held = held.slice(at);
      if (ready) out.enqueue(fix(ready));
    },
    flush(out) {
      if (held) out.enqueue(fix(held));
    },
  });
};
// Where the last whole sentence ends (after its . ! ? or line break, when a space follows); 0 if none has.
const sentenceEnd = (s: string) => {
  let end = 0;
  for (const m of s.matchAll(/[.!?\n](?=\s)/g)) end = m.index! + 1;
  return end;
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
  const first = [...(ALLOWED.get(req)?.stock.keys() ?? [])][0];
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
