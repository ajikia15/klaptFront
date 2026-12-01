// Voice agent tester. Two modes:
// - Text (default): each scenario's lines go to /api/chat with voice on, the way voice mode sends them, and the spoken
//   answers are checked: the card Kaido asks with, laptop cards, length, a short first sentence, the spoken names, the
//   goodbye. Fast and free of Groq quota; the model's answer is the same whether the words were heard or typed.
// - Audio (--audio): only to chase a reported voice bug (owner, 2026-12-01). Drives the real /ask voice mode in headless
//   Chromium through an injected mic: Silero VAD, Groq Whisper, the model, Groq Orpheus, and checks what only plays out
//   in sound: time to first sound, cards in step with the voice, the voice not failing, barge-ins. Shopper lines are
//   spoken by espeak-ng (else the app's /api/voice/say); Kaido speaks with Groq Orpheus only while the admin's "Groq
//   voice" switch is on (free key: 100 a day); off, answers show as text with no sound. Turn it on to test the voice.
//   Synthetic speech says little about how well real people are heard: the session logs answer that.
// Both run as the TESTER device, so the logs mark them TEST.
//
// Run (the app must be up: npm run dev, or any deploy):
//   npm run voice:test                                 every scenario, text
//   npm run voice:test -- parent decide                some of them
//   npm run voice:test -- --say "Hi" --say "Gaming, up to 3000 lari"   your own lines
//   npm run voice:test -- barge --audio                through the real mic and voice
//   options: --url http://localhost:5173 (default) · --audio · --headed · --max-wait 4000 (ms to first sound, audio)
// Audio once: npx playwright install chromium
// Exit code 1 when a check fails.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { plainCodes, speakable, TESTER } from "../src/kd/voice/speech.ts";

// A step: what the shopper says, `over` to say it while Kaido is talking (a barge-in), and what should come back:
// `guide` the question card ([ask:x]) Kaido shows, `cards` that it shows laptop cards, `end` that it says goodbye
// and closes the mic. A scenario with an `over` step is audio only.
const SCENARIOS = {
  guided: [
    { say: "Hi, I need a new laptop.", guide: "use" },
    { say: "Mostly for gaming." },
    { say: "Valorant and Fortnite, mostly." },
    { say: "Up to three thousand lari.", cards: true },
    { say: "Thanks, that's all. Bye.", end: true },
  ],
  names: [
    { say: "Which is better, the Legion 5 or the Legion 5 Pro?", cards: true },
    { say: "Compare those two for me." },
  ],
  decide: [
    { say: "Help me decide, I don't really know what I need.", guide: "week" },
    { say: "Browsing, video calls and some office work." },
  ],
  parent: [
    { say: "It's for my son, he's eleven. I don't know much about computers.", guide: "kid" },
    { say: "Roblox and Minecraft, mostly." },
  ],
  barge: [
    { say: "I want a laptop for university, something light." },
    { say: "Actually, it's for gaming.", over: true },
  ],
};

const arg = (k, d) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d);
const URL_ = arg("--url", "http://localhost:5173").replace(/\/$/, "");
const MAX_WAIT = Number(arg("--max-wait", 4000));
const own = process.argv.flatMap((a, i) => (process.argv[i - 1] === "--say" ? [{ say: a }] : []));
const names = process.argv.slice(2).filter((a, i, all) => !a.startsWith("--") && !["--url", "--say", "--max-wait"].includes(all[i - 1]));
const AUDIO = process.argv.includes("--audio");
const runs = (own.length ? [["custom", own]] : Object.entries(SCENARIOS).filter(([k]) => !names.length || names.includes(k))).filter(
  ([k, steps]) => AUDIO || !steps.some((x) => x.over) || (console.log(`(skipping "${k}": a barge-in, run it with --audio)`), false),
);
if (!runs.length) throw new Error(`Nothing to run (${names.join(", ") || "no scenarios"}). There are: ${Object.keys(SCENARIOS).join(", ")}`);
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const words = (s) => s.split(/\s+/).filter(Boolean).length;
let failed = 0;
const check = (ok, what) => {
  console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failed++;
};

// Text: the conversation voice mode would have, minus the sound. History keeps what was spoken, codes plain, like VoiceMode.
if (!AUDIO) {
  const FILLER = /\b(gaming|thin|laptop|notebook)\b/i;
  for (const [name, steps] of runs) {
    console.log(`\n# ${name}`);
    const msgs = [];
    const cid = crypto.randomUUID();
    for (const step of steps) {
      msgs.push({ role: "user", content: step.say });
      console.log(`\n  Shopper: ${step.say}`);
      const send = () =>
        fetch(`${URL_}/api/chat`, {
          method: "POST",
          headers: { "content-type": "application/json", "sec-fetch-site": "same-origin" },
          body: JSON.stringify({ messages: msgs.slice(-19), voice: true, cid, did: TESTER }),
        });
      let t0 = Date.now();
      let r = await send();
      // The app allows 8 chat requests a minute per address (chat.server.ts `limited`): wait it out, it isn't Kaido failing.
      while (r.status === 429) {
        console.log("  (the app's rate limit: waiting a minute)");
        await new Promise((ok) => setTimeout(ok, 61_000));
        t0 = Date.now();
        r = await send();
      }
      let raw = "", first = 0;
      for await (const chunk of r.body ?? []) (first ||= Date.now() - t0), (raw += new TextDecoder().decode(chunk));
      const said = speakable(raw.replace(/\[f:[^\]]*\]?\s*$/, ""));
      const ask = raw.match(/\[ask:(\w+)\]/)?.[1];
      const spoken = [...raw.matchAll(/\[l:(\d+)\|([^\]]*)\]/g)].map((m) => `#${m[1]} "${m[2]}"`);
      console.log(`  Kaido:   ${said || `(HTTP ${r.status})`}`);
      if (ask) console.log(`  Card:    ${ask}`);
      if (spoken.length) console.log(`  Names:   ${spoken.join(", ")}`);
      console.log(`  (first text ${first} ms)`);
      msgs.push({ role: "assistant", content: plainCodes(raw.replace(/\[f:[^\]]*\]?\s*$/, "")) || "…" });

      check(r.ok && !!said, "Kaido answered");
      const opener = said.split(/(?<=[.!?])\s/)[0] ?? "";
      check(words(opener) <= 12, `opens with a short sentence (${words(opener)} words, ≤ 12): the voice starts sooner`);
      check(words(said) <= 45, `answer is short (${words(said)} words, ≤ 45)`);
      if (ask) check(/\?\s*\[ask:\w+\]/.test(raw), `the "${ask}" card comes right after its question`);
      check(!spoken.some((n) => FILLER.test(n)), "spoken names carry no filler words");
      if (step.guide) check(ask === step.guide, `asked with the "${step.guide}" card${ask && ask !== step.guide ? ` (got "${ask}")` : ""}`);
      if (step.cards) check(spoken.length > 0, "showed laptop cards");
      if (step.end) check(/\[end\]/.test(raw), "said goodbye and ended the session");
    }
  }
  console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
  process.exit(failed ? 1 : 0);
}

const { chromium } = await import("playwright");

// The shopper's line as audio: espeak-ng (free, local), else the app's own voice route (Groq quota).
const CACHE = join(tmpdir(), "kaido-voice-test");
mkdirSync(CACHE, { recursive: true });
async function voiceOf(text) {
  const file = join(CACHE, createHash("sha1").update(text).digest("hex").slice(0, 16) + ".wav");
  if (existsSync(file)) return readFileSync(file).toString("base64");
  try {
    execFileSync("espeak-ng", ["-v", "en-us", "-s", "155", "-w", file, text]);
    return readFileSync(file).toString("base64");
  } catch {
    // no espeak-ng: Orpheus below
  }
  const r = await fetch(`${URL_}/api/voice/say`, { method: "POST", headers: { "content-type": "application/json", "sec-fetch-site": "same-origin" }, body: JSON.stringify({ text }) });
  if (!r.ok) throw new Error(`/api/voice/say answered ${r.status} for "${text}" (is the app up at ${URL_}, GROQ_API_KEY set?)`);
  const b = Buffer.from(await r.arrayBuffer());
  writeFileSync(file, b);
  return b.toString("base64");
}

// The fake mic: getUserMedia hands out a stream fed by this page's own audio graph; window.__speak plays a WAV into it.
const MIC = () => {
  const ac = new AudioContext();
  const dest = ac.createMediaStreamDestination();
  navigator.mediaDevices.getUserMedia = async () => new MediaStream(dest.stream.getAudioTracks().map((t) => t.clone()));
  window.__speak = async (b64) => {
    await ac.resume();
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    // Groq streams its WAV with an unknown length; decodeAudioData wants a real one.
    const v = new DataView(bytes.buffer);
    let data = 12;
    while (data < bytes.length - 8 && v.getUint32(data, false) !== 0x64617461) data++; // "data"
    v.setUint32(4, bytes.length - 8, true);
    v.setUint32(data + 4, bytes.length - data - 8, true);
    const src = ac.createBufferSource();
    src.buffer = await ac.decodeAudioData(bytes.buffer);
    src.connect(dest);
    src.start();
    await new Promise((r) => (src.onended = r));
  };
};

const browser = await chromium.launch({ headless: !process.argv.includes("--headed"), args: ["--autoplay-policy=no-user-gesture-required"] });

for (const [name, steps] of runs) {
  console.log(`\n# ${name}`);
  const ctx = await browser.newContext({ permissions: ["microphone"] });
  // The VAD's model and onnxruntime come from a CDN in the app; serve the same versions from node_modules.
  await ctx.route(/cdn\.jsdelivr\.net\/npm\/(@ricky0123\/vad-web|onnxruntime-web)@[^/]+\/dist\/(.+)$/, (route) => {
    const [, pkg, file] = route.request().url().match(/npm\/(@ricky0123\/vad-web|onnxruntime-web)@[^/]+\/dist\/([^?]+)/);
    const dir = pkg === "onnxruntime-web" ? "node_modules/@ricky0123/vad-web/node_modules/onnxruntime-web/dist" : "node_modules/@ricky0123/vad-web/dist";
    const path = join(root, dir, file);
    return existsSync(path) ? route.fulfill({ path }) : route.continue();
  });
  await ctx.addInitScript((id) => localStorage.setItem("chat-device", id), TESTER);
  await ctx.addInitScript(MIC);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log(`  page error: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && console.log(`  console error: ${m.text().slice(0, 200)}`));
  await page.goto(`${URL_}/ask`, { waitUntil: "networkidle" });
  const button = page.getByRole("button", { name: "Voice", exact: true });
  if (!(await button.isVisible({ timeout: 5000 }).catch(() => false))) throw new Error("No Voice button on /ask.");
  await button.click();
  const dlg = page.locator('[aria-label="Voice mode"]');
  const now = () =>
    dlg.evaluate((d) => ({ phase: d.dataset.phase, guide: d.dataset.guide, cards: d.dataset.cards, line: d.querySelector("p[aria-live]")?.textContent ?? "", sid: d.dataset.sid }));
  // Frames until `done(frame)` holds for `still` ms, or `ms` runs out.
  const watch = async (done, ms = 30_000, still = 0) => {
    const out = [];
    const t0 = Date.now();
    let since = 0;
    while (Date.now() - t0 < ms) {
      const f = { t: Date.now(), ...(await now()) };
      if (JSON.stringify({ ...f, t: 0 }) !== JSON.stringify({ ...out.at(-1), t: 0 })) out.push(f);
      if (done(f)) {
        since ||= Date.now();
        if (Date.now() - since >= still) return out;
      } else since = 0;
      await page.waitForTimeout(80);
    }
    return out;
  };

  // The greeting, then the conversation.
  const hello = await watch((f) => f.phase === "talking", 30_000);
  if (hello.at(-1)?.phase !== "talking") {
    check(false, `voice mode never started talking (stuck at "${hello.at(-1)?.phase}": ${hello.at(-1)?.line})`);
    await ctx.close();
    continue;
  }
  await watch((f) => f.phase === "listening", 20_000, 600);
  const { sid } = await now();

  for (const [i, step] of steps.entries()) {
    const audio = await voiceOf(step.say);
    console.log(`\n  Shopper: ${step.say}${step.over ? " (over Kaido)" : ""}`);
    await page.evaluate((b) => window.__speak(b), audio);
    const end = Date.now();
    // Before a barge-in, only until Kaido starts talking; otherwise until it's done and listening again.
    const fr = steps[i + 1]?.over
      ? await watch((f) => f.phase === "talking", 20_000, 700)
      : await watch((f) => f.phase === "listening" || f.phase === "paused" || f.phase === "error", 40_000, 1200);
    const talk = fr.find((f) => f.phase === "talking");
    // The caption shows the heard words once Whisper is back: the last thinking line before Kaido talks.
    const heard = fr.filter((f) => f.phase === "thinking" && (!talk || f.t < talk.t)).at(-1)?.line;
    const said = [...new Set(fr.filter((f) => f.phase === "talking").map((f) => f.line))];
    console.log(`  Heard:   ${heard ?? "(nothing)"}`);
    said.forEach((l) => console.log(`  Kaido:   ${l}`));
    const last = fr.at(-1);
    if (last?.guide) console.log(`  Card:    ${last.guide}`);
    if (last?.cards) console.log(`  Cards:   ${last.cards}`);
    if (last?.phase !== "talking" && last?.line && !said.includes(last.line)) console.log(`  Screen:  ${last.line}`);

    // No talking but a new line on screen: the answer came, the voice didn't (Groq's TTS limit, the network).
    const shown = last && last.line !== heard && last.line !== fr[0].line;
    check(!!talk || !!shown, "Kaido answered");
    check(!!talk, talk ? "Kaido said it out loud" : "Kaido said it out loud (the answer only showed as text: TTS failed, likely Groq's rate limit)");
    if (talk) check(talk.t - end <= MAX_WAIT, `first sound ${talk.t - end} ms after the shopper stopped (≤ ${MAX_WAIT})`);
    const g = fr.find((f) => f.guide && f.guide !== fr[0].guide);
    if (g) check(/\?\s*$/.test(g.line), `the "${g.guide}" card showed with its question ("${g.line}")`);
    const early = fr.find((f) => f.cards && f.phase === "thinking" && f.cards !== fr[0].cards);
    check(!early, "laptop cards showed only once Kaido spoke about them");
    if (!steps[i + 1]?.over) check(words(said.join(" ")) <= 45, `answer is short (${words(said.join(" "))} words, ≤ 45)`);
    if (step.guide) check(fr.some((f) => f.guide === step.guide), `asked with the "${step.guide}" card`);
    if (step.cards) check(fr.some((f) => f.cards), "showed laptop cards");
    if (step.end) check(last?.phase === "paused", "said goodbye and closed the mic");
  }
  console.log(`\n  Replay: ${URL_}/admin/voice/${sid}`);
  await page.getByRole("button", { name: "Close voice mode" }).click(); // closing sends the session's last log lines
  await page.waitForTimeout(800);
  await ctx.close();
}
await browser.close();
console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
