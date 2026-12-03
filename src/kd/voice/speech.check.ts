// Run: node --experimental-strip-types src/kd/voice/speech.check.ts
import assert from "node:assert/strict";
import { GAP, clipDb, fit, followUps, frameDb, heard, plainCodes, roomDb, screens, sentences, speakable, transcript, wav } from "./speech.ts";

assert.equal(speakable("The [l:3|Lenovo Legion 5] is 2,500 ₾. **Light** too.\n[f:Anything lighter?|Compare]"), "The Lenovo Legion 5 is 2,500 lari. Light too.");
assert.equal(speakable("Or the [l:4], if you game. [Gaming|Study]"), "Or the, if you game."); // a bare code or a stray bracket is never read
assert.equal(plainCodes("The [l:3|Lenovo Legion 5] fits."), "The [l:3] fits.");
assert.equal(plainCodes("What will you use it for? [ask:use]"), "What will you use it for?");
assert.equal(speakable("Take care, bye! [end]"), "Take care, bye!");
assert.deepEqual(followUps("Fits you.\n[f:Anything lighter?| Compare |]"), ["Anything lighter?", "Compare"]);
// Only finished sentences leave; decimals and an unfinished tail stay.
assert.deepEqual(sentences("Sure. It weighs 2.5 kg! And the"), [["Sure.", "It weighs 2.5 kg!"], "And the"]);
assert.deepEqual(sentences("Is that ok?"), [[], "Is that ok?"]); // the last one waits for the stream to end

// Pieces stay under the limit, cut at a comma when there is one, and lose nothing.
const long = "For university work you want something light, with a battery that lasts the day, and the ThinkPad does that well while staying cheap, and it also has a good keyboard for long essays at night.";
const parts = fit(long);
assert.ok(parts.length > 1 && parts.every((p) => p.length <= 180), String(parts));
assert.ok(parts[0].endsWith(","));
assert.equal(parts.join(" "), long);
assert.deepEqual(fit("Short."), ["Short."]);

// 16-bit mono WAV: 44-byte header, 2 bytes a sample.
assert.equal(wav(new Float32Array(16_000)).size, 44 + 32_000);

const seg = (text: string, no_speech_prob = 0.01, avg_logprob = -0.2) => ({ text, no_speech_prob, avg_logprob });
const prompt = "Kaido laptop shop. ThinkPad, Legion, RTX 4060.";
assert.equal(heard([seg(" I need a laptop for university.")], prompt), "I need a laptop for university.");
assert.equal(heard([seg(" Thank you."), seg(" hmm", 0.95), seg(" Kaido laptop shop.")], prompt), ""); // phantom, no speech, prompt read back

// Replay: only screens, a long quiet cut to GAP.
const sc = (t: number, line: string) => ({ t, k: "screen" as const, phase: "talking", line, cards: [] as number[], guide: null as string | null, compare: null, pills: [] as string[] });
const r = screens([sc(0, "a"), { t: 10, k: "heard", text: "hi" }, sc(500, "b"), sc(60_500, "c"), sc(61_000, "d")]);
assert.deepEqual(r.map((x) => [x.t, x.line]), [[0, "a"], [500, "b"], [500 + GAP, "c"], [1000 + GAP, "d"]]);
const tr = transcript([
  { t: 0, k: "heard", text: "a gaming laptop" },
  { ...sc(1200, "Two good fits."), cards: [73] },
  { ...sc(1900, "Two good fits."), cards: [73] }, // nothing new: no line
  { t: 2000, k: "cut" },
  { ...sc(65_000, "Which games?"), phase: "listening", guide: "games", cards: [73] },
]);
assert.deepEqual(tr.map((l) => `${l.at} ${l.who}: ${l.text}`), ["0:00 Shopper said: a gaming laptop", "0:01 Kaido: Two good fits.", "0:01 Cards: #73", "0:02 : Shopper talked over Kaido", "1:05 Card: games"]);
console.log("speech.check ok");

// Room loudness: a tone at 0.5 amplitude is about -9 dB, silence far below; the room is the median, the clip its loud frames.
const tone = (n: number, a: number) => Float32Array.from({ length: n }, (_, i) => a * Math.sin(i / 3));
assert.ok(Math.abs(frameDb(tone(512, 0.5)) + 9) < 1, String(frameDb(tone(512, 0.5))));
assert.ok(frameDb(new Float32Array(512)) < -100);
assert.equal(roomDb([-60, -50, -40]), -50);
const mix = new Float32Array(512 * 10); mix.set(tone(512 * 2, 0.5)); // two loud frames, eight silent
assert.ok(clipDb(mix) > -12, "the loud part sets a clip's level, not its pauses");
assert.ok(transcript([{ t: 0, k: "drop", db: -40, room: -38 }])[0].text.includes("no louder than the room"));
