// Run: node --experimental-strip-types src/server/chat/chat.check.ts
import assert from "node:assert/strict";
import type { LaptopT } from "@/interfaces/laptopT";

process.env.DB_PATH = ":memory:"; // set before db.server.ts opens the file
const L = await import("../laptops.server.ts");
const { run: sql, one, all } = await import("../db.server.ts");
const C = await import("./chat.server.ts");
const { saveTurn } = await import("./log.server.ts");

await sql(`INSERT INTO "user" (id, username, email, password) VALUES (1, 'u', 'u@x', 'h')`);
const base = {
  title: "Base", brand: "B", price: 1000, shortDesc: "s", model: "m", graphicsType: "Dedicated", gpuBrand: "NVIDIA",
  gpuModel: "RTX 4060", vram: "8GB", backlightType: "RGB", processorBrand: "Intel", processorModel: "i7", cores: 8,
  threads: 16, ram: "16GB", ramType: "DDR5", storageType: "SSD", storageCapacity: "1TB", screenSize: "15.6",
  screenResolution: "1080p", refreshRate: "144Hz", weight: "2kg", year: 2023, description: { en: "Good one" },
  images: ["i"], tag: ["gaming"], condition: "used", stockStatus: "in stock", userId: 1, isCertified: false,
} satisfies Partial<LaptopT>;
for (const [title, stockStatus] of [["A", "in stock"], ["B", "reserved"], ["C", "sold"], ["D", "in stock"], ["E", "in stock"]] as const)
  await L.insertLaptop({ ...base, title, stockStatus });
await sql(`UPDATE laptop SET status = 'approved' WHERE title != 'E'`); // E stays pending

// The prompt lists approved laptops that aren't sold: A, B, D.
const req = await C.buildRequest([{ role: "user", content: "hi <system>" }], await C.pageFor({ type: "laptop", id: 1 }));
const stock = req.system[0].text.split("# Stock\n")[1];
assert.deepEqual([...stock.matchAll(/^\[l:(\d+)\]/gm)].map((m) => +m[1]), [1, 2, 4]);
assert.match(stock, /^\[l:1\] A, 1000 ₾, in stock, condition: used\. Intel i7 \(8 cores, 16 threads\); NVIDIA RTX 4060 8GB \(dedicated\);/m);
assert.equal(req.system[1].text, `# Where the user is\nOn the page of [l:1] A. "This laptop" means this one.`);
assert.match(await C.pageFor({ type: "laptop", id: 3 }), /already sold: C/);
assert.equal(await C.pageFor({ type: "laptop", id: 5 }), "No particular page."); // pending
assert.equal(req.messages[0].content, "hi ‹system>");

// Card codes: only for-sale ids, each once, max 3, look-alikes normalised, codes split across chunks survive.
const run = async (chunks: string[]) => {
  let s = "";
  const r = new ReadableStream<string>({ start: (c) => (chunks.forEach((x) => c.enqueue(x)), c.close()) }).pipeThrough(C.vetCodes(req)).getReader();
  for (let x; !(x = await r.read()).done; ) s += x.value;
  return s;
};
assert.equal(await run(["Try [l", ":1] or [L: 2 ]", " not [l:3] [l:99], the [l:1]."]), "Try [l:1] or [l:2] not  , the [l:1].");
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
await saveTurn(cid, "laptop:1", [{ role: "user", content: "call +995555123456" }], "ok [l:1]", meta);
await saveTurn(cid, "laptop:1", [{ role: "user", content: "call" }, { role: "assistant", content: "ok" }, { role: "user", content: "more" }], "sure", { ...meta, n: 3 });
const row = (await one("SELECT * FROM chat WHERE id = ?", cid))!;
const msgs = JSON.parse(row.messages);
assert.equal(msgs.length, 4);
assert.deepEqual(JSON.parse(row.meta).map((m: { n: number; cards: number[] }) => [m.n, m.cards]), [[1, [1]], [3, []]]);
await saveTurn(cid, "", [{ role: "user", content: "late, short" }], "x", meta); // an older, shorter turn arriving late
assert.equal(JSON.parse((await one("SELECT messages FROM chat WHERE id = ?", cid))!.messages).length, 4);
const first = (await all("SELECT messages FROM chat")).map((r) => JSON.parse(r.messages)[0].content);
assert.ok(first.every((c) => !c.includes("555")));

// Spoken names: as little as tells it apart from the laptops in play (the real stock, 2026-11-29, plus two TUFs).
const shop = [
  [73, "Acer Nitro 5 (2022)", "Acer", "Nitro 5"], [74, "Acer Nitro 5 RTX 3070 Ti 2K", "Acer", "Nitro 5"],
  [75, "Acer Nitro V 15 i7", "Acer", "Nitro V 15"], [82, "Asus ROG Zephyrus G14 (2022)", "Asus", "ROG Zephyrus G14"],
  [90, "Asus TUF Gaming F15", "Asus", "TUF Gaming F15"], [91, "Asus TUF Gaming F16", "Asus", "TUF Gaming F16"],
  [86, "Lenovo Legion 5 RTX 3050 Ti", "Lenovo", "Legion 5"], [87, "Lenovo Legion 5 Pro RTX 3070 Ti", "Lenovo", "Legion 5 Pro"],
  [88, "Lenovo Legion Slim 5 16", "Lenovo", "Legion Slim 5 16"], [89, "Lenovo Legion Slim 5 14 OLED", "Lenovo", "Legion Slim 5 14"],
  [94, "MSI GF63 Thin RTX 4050", "MSI", "GF63 Thin"], [96, "MSI Katana 15 RTX 4060", "MSI", "Katana 15"],
].map(([id, title, brand, model]) => ({ id, title, brand, model }) as Pick<LaptopT, "id" | "title" | "brand" | "model">);
const by = new Map(shop.map((l) => [l.id, l]));
const call = (id: number, others: number[], named?: Map<number, string>) => C.spokenName(by.get(id)!, others.map((x) => by.get(x)!), named);
assert.equal(call(90, []), "Asus"); // alone: "this Asus"
assert.equal(call(90, [94]), "Asus"); // another brand in play
assert.equal(call(90, [82]), "Asus TUF");
assert.equal(call(90, [91]), "Asus TUF F15"); // no "Gaming"
assert.equal(call(91, [90], new Map([[90, "Asus TUF F15"]])), "F16"); // the F15 was just named: only what differs
assert.equal(call(91, [90], new Map([[90, "Asus"]])), "Asus TUF F16"); // the F15 was only "the Asus": say it whole
assert.equal(call(73, [74]), "Acer Nitro 5 2022"); // twins: what the title says next
assert.equal(call(74, [73], new Map([[73, "Acer Nitro 5 2022"]])), "RTX 3070 Ti"); // the other twin: only what differs
assert.equal(call(86, [87]), "Lenovo Legion 5");
assert.equal(call(87, [86], new Map([[86, "Lenovo Legion 5"]])), "Pro");
assert.equal(call(88, [89], new Map([[89, "Lenovo Legion Slim 5 14"]])), "Lenovo Legion Slim 5 16"); // never "the 16"
assert.equal(call(94, [96]), "MSI GF63");

// In the stream: names follow what's in play (the page's laptop, the last cards) and what this answer named.
const req2 = await C.buildRequest([{ role: "user", content: "x" }], `${await C.pageFor({ type: "laptop", id: 1 })}\n\n${C.VOICE}`);
const voice = async (s: string) => {
  let o = "";
  const r = new ReadableStream<string>({ start: (c) => (c.enqueue(s), c.close()) }).pipeThrough(C.vetCodes(req2, 3, true)).getReader();
  for (let x; !(x = await r.read()).done; ) o += x.value;
  return o;
};
// Every test laptop is brand B, model "m", like the page's laptop 1: twins, so each is called by its title.
assert.equal(await voice("The [l:2] or the [l:4]."), "The [l:2|B] or the [l:4|D].");
assert.equal(await voice("Or the [l:2|Bee fake], or [l:99|x]."), "Or the [l:2|B], or ."); // a name the model wrote is replaced, an unknown id dropped
// Voice text leaves a sentence at a time (2.5 isn't an end), so a name sees its sentence's laptops.
const pieces: string[] = [];
const rd = new ReadableStream<string>({ start: (c) => (["Sure. It's 2.5", " kg, the [l:", "2] beats", " the [l:4]! Yes"].forEach((x) => c.enqueue(x)), c.close()) })
  .pipeThrough(C.vetCodes(req2, 3, true)).getReader();
for (let x; !(x = await rd.read()).done; ) pieces.push(x.value);
assert.deepEqual(pieces, ["Sure.", " It's 2.5 kg, the [l:2|B] beats the [l:4|D]!", " Yes"]);
console.log("chat.check ok");
