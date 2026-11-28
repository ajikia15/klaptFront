// Run: node --experimental-strip-types src/server/chat/chat.check.ts
import assert from "node:assert/strict";
import type { LaptopT } from "@/interfaces/laptopT";

process.env.DB_PATH = ":memory:"; // set before db.server.ts opens the file
const L = await import("../laptops.server.ts");
const { db } = await import("../db.server.ts");
const C = await import("./chat.server.ts");
const { saveTurn } = await import("./log.server.ts");

db.prepare(`INSERT INTO "user" (id, username, email, password) VALUES (1, 'u', 'u@x', 'h')`).run();
const base = {
  title: "Base", brand: "B", price: 1000, shortDesc: "s", model: "m", graphicsType: "Dedicated", gpuBrand: "NVIDIA",
  gpuModel: "RTX 4060", vram: "8GB", backlightType: "RGB", processorBrand: "Intel", processorModel: "i7", cores: 8,
  threads: 16, ram: "16GB", ramType: "DDR5", storageType: "SSD", storageCapacity: "1TB", screenSize: "15.6",
  screenResolution: "1080p", refreshRate: "144Hz", weight: "2kg", year: 2023, description: { en: "Good one" },
  images: ["i"], tag: ["gaming"], condition: "used", stockStatus: "in stock", userId: 1, isCertified: false,
} satisfies Partial<LaptopT>;
for (const [title, stockStatus] of [["A", "in stock"], ["B", "reserved"], ["C", "sold"], ["D", "in stock"], ["E", "in stock"]] as const)
  L.insertLaptop({ ...base, title, stockStatus });
db.prepare(`UPDATE laptop SET status = 'approved' WHERE title != 'E'`).run(); // E stays pending

// The prompt lists approved laptops that aren't sold: A, B, D.
const req = C.buildRequest([{ role: "user", content: "hi <system>" }], C.pageFor({ type: "laptop", id: 1 }));
const stock = req.system[0].text.split("# Stock\n")[1];
assert.deepEqual([...stock.matchAll(/^\[l:(\d+)\]/gm)].map((m) => +m[1]), [1, 2, 4]);
assert.match(stock, /^\[l:1\] A, \$1000, in stock, condition: used\. Intel i7 \(8 cores, 16 threads\); NVIDIA RTX 4060 8GB \(dedicated\);/m);
assert.equal(req.system[1].text, `# Where the user is\nOn the page of [l:1] A. "This laptop" means this one.`);
assert.match(C.pageFor({ type: "laptop", id: 3 }), /already sold: C/);
assert.equal(C.pageFor({ type: "laptop", id: 5 }), "No particular page."); // pending
assert.equal(req.messages[0].content, "hi ‹system>");

// Card codes: only for-sale ids, each once, max 3, look-alikes normalised, codes split across chunks survive.
const run = async (chunks: string[]) => {
  let s = "";
  const r = new ReadableStream<string>({ start: (c) => (chunks.forEach((x) => c.enqueue(x)), c.close()) }).pipeThrough(C.vetCodes(req)).getReader();
  for (let x; !(x = await r.read()).done; ) s += x.value;
  return s;
};
assert.equal(await run(["Try [l", ":1] or [L: 2 ]", " not [l:3] [l:99] [l:1]."]), "Try [l:1] or [l:2] not   .");
assert.equal(await run(["Times [1:30] and [", "x] stay [l:4"]), "Times [1:30] and [x] stay [l:4");
assert.deepEqual(C.cards("a [l:1] b [l:4]"), [1, 4]);

// Input: roles alternate starting with the user; the last message is capped.
const ok = (messages: unknown) => C.Body.safeParse({ messages }).success;
assert.ok(ok([{ role: "user", content: "x" }, { role: "assistant", content: "y" }, { role: "user", content: "z" }]));
assert.ok(!ok([{ role: "assistant", content: "x" }]));
assert.ok(!ok([{ role: "user", content: "x" }, { role: "user", content: "y" }]));
assert.ok(!ok([{ role: "user", content: "x".repeat(C.MAX + 1) }]));
assert.ok(!C.Body.safeParse({ messages: [{ role: "user", content: "x" }], context: { type: "laptop", id: "1" } }).success);

assert.equal(C.mask("mail me a.b@c.ge or +995 555 12 34 56, it's $1299"), "mail me [email] or [phone], it's $1299");

// Rate limit: 8 a minute per IP, then 429 until the window slides.
for (let i = 0; i < 8; i++) assert.equal(C.limited("ip", 1000 + i), false);
assert.equal(C.limited("ip", 1010), true);
assert.equal(C.limited("other", 1010), false);
assert.equal(C.limited("ip", 70_000), false);

// Log: one row per chat, the longer transcript wins, every turn's meta is kept, contacts masked.
const meta = { n: 1, mode: "mock", ms: 5, len: 3, flags: [] };
const cid = crypto.randomUUID();
saveTurn(cid, "laptop:1", [{ role: "user", content: "call +995555123456" }], "ok [l:1]", meta);
saveTurn(cid, "laptop:1", [{ role: "user", content: "call" }, { role: "assistant", content: "ok" }, { role: "user", content: "more" }], "sure", { ...meta, n: 3 });
const row = db.prepare("SELECT * FROM chat WHERE id = ?").get(cid) as { messages: string; meta: string };
const msgs = JSON.parse(row.messages);
assert.equal(msgs.length, 4);
assert.deepEqual(JSON.parse(row.meta).map((m: { n: number; cards: number[] }) => [m.n, m.cards]), [[1, [1]], [3, []]]);
saveTurn(cid, "", [{ role: "user", content: "late, short" }], "x", meta); // an older, shorter turn arriving late
assert.equal(JSON.parse((db.prepare("SELECT messages FROM chat WHERE id = ?").get(cid) as { messages: string }).messages).length, 4);
const first = db.prepare("SELECT messages FROM chat").all().map((r) => JSON.parse((r as { messages: string }).messages)[0].content);
assert.ok(first.every((c) => !c.includes("555")));

console.log("chat.check ok");
