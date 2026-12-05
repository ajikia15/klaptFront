// Competitor prices, one run: reads Zoommer and Alta, finds the closest new laptop for each of our new and
// like-new listings, and saves it to competitor_offers for the owner to approve on /admin/prices.
// It never writes to a listing: only approving on /admin/prices sets competitorShop/competitorPrice.
// How each shop is read, and its traps: claude-ctx projects/kaido/docs/competitor-prices.md.
// The matching rule (closest model, at least 500 ₾ cheaper): claude-ctx projects/kaido/plans/competitor-price-comparison.md.
//
// Run:   TURSO_DATABASE_URL=... TURSO_AUTH_TOKEN=... node scripts/competitor-prices.mjs [--dry]
//        --dry prints the matches and writes nothing. About 10-30 requests, one per second.
// Check: node scripts/competitor-prices.mjs --check   (parsing and matching, no network, no DB)
import assert from "node:assert/strict";
import { promisify } from "node:util";
import { execFile as execFileCb } from "node:child_process";

const execFile = promisify(execFileCb);

const MIN_GAP = 500; // ₾ we must be cheaper by (owner, 2026-12-05)
const MAX_DISTANCE = 3;
const THEIR_YEAR = new Date().getFullYear(); // ponytail: their stock is new, so it counts as this year's model
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

// Must stay identical to the table in src/server/db.server.ts (either side may create it first).
export const SCHEMA = `CREATE TABLE IF NOT EXISTS competitor_offers (id INTEGER PRIMARY KEY AUTOINCREMENT, laptop_id INTEGER NOT NULL, shop TEXT NOT NULL, product_id TEXT NOT NULL, name TEXT NOT NULL, specs TEXT NOT NULL DEFAULT '{}', price INTEGER NOT NULL, url TEXT NOT NULL, distance REAL, status TEXT NOT NULL DEFAULT 'pending', checked_at TEXT NOT NULL, decided_at TEXT, UNIQUE (laptop_id, shop, product_id))`;

// ---- Parsing (shared by both shops and our listings) ----

const lower = (s) => String(s ?? "").toLowerCase().replace(/[®™]/g, "");
// Longest first where one name contains another ("legion 5 pro" before "legion 5").
const FAMILIES = ["legion pro 5", "legion pro 7", "legion slim 5", "legion slim 7", "legion 5 pro", "legion 5", "legion 7", "legion 9", "loq",
  "ideapad gaming", "rog strix scar", "rog strix", "zephyrus", "tuf", "katana", "cyborg", "gf63", "thin", "bravo", "sword", "vector", "raider",
  "stealth", "nitro v", "nitro 5", "nitro", "helios neo", "helios 300", "helios", "victus", "omen", "aorus", "blade"];
// A family's direct successor, so our older model meets their current one (plan, section 1).
const SUCCESSOR = { "nitro 5": "nitro v", nitro: "nitro v", "helios 300": "helios neo", "legion 5 pro": "legion pro 5", gf63: "thin" };
export function family(name) {
  const s = lower(name);
  const f = FAMILIES.find((x) => new RegExp(`(^|\\W)${x}(\\W|$)`).test(s));
  return f ? (SUCCESSOR[f] ?? f) : null;
}
// GPU tiers (plan, section 1). null = unknown, which never matches.
export function gpuTier(s) {
  s = lower(s);
  if (/rx\s*6800s/.test(s)) return 3;
  const m = s.match(/(?:rtx|gtx)\s*(\d{4})\s*(ti)?/);
  if (!m) return /iris|uhd|radeon|arc|intel graphics/.test(s) ? 0 : null;
  const n = +m[1], ti = !!m[2];
  if ([1650, 1660, 2050, 3050, 4050, 5050].includes(n)) return 1;
  if (n === 3070 && ti) return 3;
  if (n === 5070 && ti) return 4;
  if ([2060, 2070, 2080, 3060, 4060, 5060, 3070].includes(n)) return 2;
  if ([4070, 5070, 3080].includes(n)) return 3;
  return n >= 4080 ? 4 : null;
}
// 3/5/7/9 from "i7-13620H", "Ryzen 7-250", "Core Ultra 9-290HX", "Ryzen AI 7 350", "Core 5 210H".
export function cpuClass(s) {
  const m = lower(s).match(/(?:\bi|core\s+(?:ultra\s+x?)?|ultra\s+x?|ryzen\s+(?:ai\s+)?)([3579])(?!\d)/);
  return m ? +m[1] : null;
}
const num = (s) => {
  const m = String(s ?? "").match(/(\d+(?:\.\d+)?)/);
  return m ? +m[1] : null;
};
export const gb = (s) => {
  const m = String(s ?? "").match(/(\d+(?:\.\d+)?)\s*(TB|GB)/i);
  return m ? +m[1] * (/tb/i.test(m[2]) ? 1024 : 1) : null;
};

// Distance (plan, section 1): 0 = same specs; over MAX_DISTANCE is too loose to show.
export function distance(ours, theirs) {
  const steps = Math.abs(cpuClass(ours.cpu) - cpuClass(theirs.cpu)) / 2;
  return 2 * steps + Math.abs(Math.log2(gb(ours.ram) / gb(theirs.ram))) + Math.abs(Math.log2(gb(ours.storage) / gb(theirs.storage)))
    + 0.5 * Math.abs(ours.year - THEIR_YEAR) + Math.abs(num(ours.screen) - num(theirs.screen));
}
// null when it's a match, otherwise why not. ours/theirs: { brand, name, cpu, gpu, ram, storage, screen, price, year? }.
export function whyNot(ours, theirs) {
  if (lower(ours.brand) !== lower(theirs.brand)) return "brand";
  if (!family(ours.name) || family(ours.name) !== family(theirs.name)) return "family";
  const g = gpuTier(ours.gpu);
  if (g === null || g !== gpuTier(theirs.gpu)) return "gpu";
  const a = cpuClass(ours.cpu), b = cpuClass(theirs.cpu);
  if (!a || !b || Math.abs(a - b) > 2) return "cpu";
  if (theirs.price - ours.price < MIN_GAP) return "gap";
  if (!gb(theirs.ram) || !gb(theirs.storage) || !num(theirs.screen)) return "specs";
  if (Math.abs(num(ours.screen) - num(theirs.screen)) > 1) return "screen";
  if (distance(ours, theirs) > MAX_DISTANCE) return "distance";
  return null;
}

// Specs from a product page's specificationGroup. The two shops share a backend but name the fields differently.
export function pageSpecs(groups) {
  const s = Object.fromEntries((groups ?? []).flatMap((g) => g.specifications).map((x) => [x.specificationName?.trim(), x.specificationMeaning]));
  const gpu = s["Graphics processor"] ?? s["Graphic Processor"];
  return {
    cpu: s["Central processor"] ?? [s["Type of Processor/Chipset"], s["Processor"]].filter(Boolean).join(" "),
    gpu: gpu === "default" ? "" : (gpu ?? ""),
    ram: s["RAM"] ?? "",
    storage: s["Internal memory"] ?? s["SSD"] ?? "",
    screen: s["Screen size"] ?? s["Diagonal"] ?? "",
    resolution: s["Resolution"] ?? "",
    refresh: s["Refresh rate"] ?? s["Refresh Rate"] ?? "",
    panel: s["Screen type"] ?? s["Screen/Panel Type"] ?? "",
  };
}
// Zoommer names carry most specs: "Lenovo Legion 5 Oled 83Q7000QRK, AMD Ryzen 7-250, Nvidia GeForce RTX 5060 8GB, 32GB RAM SSD 1TB, ...".
export function zoommerNameSpecs(name) {
  return {
    cpu: String(name).split(",")[1]?.trim() ?? "",
    gpu: String(name).match(/(?:rtx|gtx|radeon)[^,]*/i)?.[0] ?? "",
    ram: String(name).match(/(\d+)\s*GB\s*RAM/i)?.[1] + "GB",
    storage: String(name).match(/SSD\s*(\d+\s*(?:TB|GB))/i)?.[1] ?? "",
  };
}

// ---- Network ----

// curl, not fetch: Alta's Cloudflare returns 403 to Node's TLS fingerprint (fetch and https alike) but lets curl through.
let requests = 0;
async function get(url) {
  await new Promise((r) => setTimeout(r, 1000)); // ponytail: one request a second, a few dozen a run
  requests++;
  const { stdout } = await execFile("curl", ["-sSf", "--max-time", "30", "-A", UA, "-H", "Accept-Language: en", url], { maxBuffer: 50e6 });
  return stdout;
}
const nextData = async (url) => {
  const m = (await get(url)).match(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s);
  if (!m) throw new Error(`no __NEXT_DATA__ in ${url}`);
  return JSON.parse(m[1]).props.pageProps;
};

// Zoommer: every laptop in one call; a product page only for a candidate (screen and stock aren't in the list).
async function zoommer(prefilter) {
  const { products } = JSON.parse(await get("https://zoommer.ge/api/proxy/v1/Products/v3?CategoryId=531&Limit=200&Page=1"));
  const out = [];
  for (const p of products) {
    const c = { shop: "Zoommer", id: String(p.id), brand: p.brandName || p.name.split(" ")[0], name: p.name, price: p.price, url: `https://zoommer.ge/en/${p.route}`, ...zoommerNameSpecs(p.name) };
    if (!prefilter(c)) continue;
    const pr = (await nextData(c.url)).initialProductData.product;
    if (!pr.isInStock) continue; // the list's isInStock is always false; the page's is real
    out.push({ ...c, ...Object.fromEntries(Object.entries(pageSpecs(pr.specificationGroup)).filter(([, v]) => v)), price: pr.price });
  }
  return out;
}

// Alta: server-rendered listing pages, 16 products each, narrowed with ?sm= filter ids (its JSON API is Cloudflare-blocked).
const ALTA_BRAND = { lenovo: 5860, asus: 38798, acer: 4807, hp: 48340, msi: 51463 };
const ALTA_GAMING = "74064,78950";
const ALTA_RAM = [44145, 73863, 41830, 51459, 75888, 79369, 80321, 114361]; // 16, 32, 8, 24, 64, 36, 48, 128 GB
async function alta(brands, prefilter) {
  const list = new Map();
  for (const b of brands) {
    if (!ALTA_BRAND[b]) continue;
    const base = `https://alta.ge/en/computers-accessories/laptop-c34s?sm=${ALTA_GAMING}_${ALTA_BRAND[b]}`;
    const L = (await nextData(base)).initialListingData;
    const pages = [L];
    for (const ram of L.hasNextPage ? ALTA_RAM : []) {
      if (pages.slice(1).reduce((n, p) => n + p.products.length, 0) >= L.productsCount) break;
      const R = (await nextData(`${base}_${ram}`)).initialListingData;
      if (R.productsCount > L.productsCount) continue; // a combination with no results makes Alta drop every filter
      if (R.hasNextPage) console.warn(`alta: ${b} + RAM ${ram} still has a next page, some laptops skipped`);
      pages.push(R);
    }
    for (const p of pages.flatMap((x) => x.products)) list.set(p.id, p);
  }
  const out = [];
  for (const p of list.values()) {
    if (!(p.storageQuantity > 0)) continue; // units in stock; the JSON-LD says InStock regardless
    const c = { shop: "Alta", id: String(p.id), brand: p.brandName || p.name.split(" ")[0], name: p.name, price: p.price, url: `https://alta.ge/en/${p.route}` };
    if (!prefilter(c)) continue; // Alta names have no specs, so this checks brand, family and price gap only
    const pr = (await nextData(c.url)).initialProductData.product;
    out.push({ ...c, ...pageSpecs(pr.specificationGroup), price: pr.price });
  }
  return out;
}

// ---- Run ----

const ourSpecs = (l) => ({
  id: l.id, brand: l.brand, name: l.title, price: l.price, cpu: l.processorModel, gpu: l.gpuModel, ram: l.ram,
  storage: l.storageCapacity, screen: l.screenSize, year: l.year,
});

async function main(dry) {
  const { createClient } = await import("@libsql/client");
  const db = createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN });
  const ours = (
    await db.execute(`SELECT * FROM laptop WHERE status = 'approved' AND stockStatus = 'in stock' AND condition IN ('new', 'like-new')`)
  ).rows.map(ourSpecs);
  // A candidate is worth a product-page request only if some listing could still match it.
  const could = (c) => ours.some((o) => {
    const why = whyNot(o, { ...c, ram: c.ram || "16GB", storage: c.storage || "512GB", screen: o.screen, gpu: c.gpu || o.gpu, cpu: c.cpu || o.cpu });
    return why === null || why === "distance";
  });
  const brands = [...new Set(ours.map((o) => lower(o.brand)))];
  const theirs = [...(await zoommer(could)), ...(await alta(brands, could))];

  const now = new Date().toISOString();
  const best = [];
  for (const o of ours) {
    const m = theirs
      .filter((t) => whyNot(o, t) === null)
      .map((t) => ({ t, d: distance(o, t) }))
      .sort((a, b) => a.d - b.d || a.t.price - b.t.price)[0]; // closest; equally close -> the cheaper one
    if (m) best.push({ o, ...m });
  }
  for (const { o, t, d } of best)
    console.log(`${o.name} ${o.price} ₾  ->  ${t.shop}: ${t.name} ${t.price} ₾ (distance ${d.toFixed(1)}, ${t.price - o.price} ₾ more)`);
  console.log(`${best.length} matches for ${ours.length} listings, ${theirs.length} candidates checked, ${requests} requests`);
  if (dry) return;

  await db.execute(SCHEMA);
  const specsOf = (t) => JSON.stringify({ cpu: t.cpu, gpu: t.gpu, ram: t.ram, storage: t.storage, screen: t.screen, resolution: t.resolution ?? "", refresh: t.refresh ?? "", panel: t.panel ?? "" });
  await db.batch(
    [
      // Undecided offers from earlier runs that aren't today's best are stale; approved and rejected ones stay.
      ...ours.map((o) => {
        const m = best.find((b) => b.o.id === o.id);
        return m
          ? { sql: `DELETE FROM competitor_offers WHERE laptop_id = ? AND status = 'pending' AND NOT (shop = ? AND product_id = ?)`, args: [o.id, m.t.shop, m.t.id] }
          : { sql: `DELETE FROM competitor_offers WHERE laptop_id = ? AND status = 'pending'`, args: [o.id] };
      }),
      // A new price on an approved offer sends it back for approval: nothing reaches the shop unapproved.
      ...best.map(({ o, t, d }) => ({
        sql: `INSERT INTO competitor_offers (laptop_id, shop, product_id, name, specs, price, url, distance, checked_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT (laptop_id, shop, product_id) DO UPDATE SET name = excluded.name, specs = excluded.specs, url = excluded.url,
              distance = excluded.distance, checked_at = excluded.checked_at,
              status = CASE WHEN status = 'approved' AND price <> excluded.price THEN 'pending' ELSE status END, price = excluded.price`,
        args: [o.id, t.shop, t.id, t.name, specsOf(t), t.price, t.url, Math.round(d * 10) / 10, now],
      })),
    ],
    "write",
  );
  console.log(`saved ${best.length} offers to competitor_offers; review them on /admin/prices`);
}

function check() {
  assert.equal(family("Lenovo Legion 5 Oled 83Q7000QRK, AMD Ryzen 7-250"), "legion 5");
  assert.equal(family("Lenovo Legion 5 Pro RTX 3070 Ti"), "legion pro 5");
  assert.equal(family("Lenovo Legion Pro 5 16\" 83NN006GRK"), "legion pro 5");
  assert.equal(family("Lenovo Legion Slim 5 16"), "legion slim 5");
  assert.equal(family("Acer Nitro 5 (2022)"), "nitro v");
  assert.equal(family("MSI GF63 Thin RTX 4050"), "thin");
  assert.equal(family("ASUS ROG STRIX SCAR G18 18\""), "rog strix scar");
  assert.equal(family("Apple MacBook Neo 13"), null);
  assert.deepEqual(["RTX 3050 Ti", "RTX 4060", "Nvidia RTX5060", "RTX 3070 Ti", "RX 6800S", "NVIDIA GeForce RTX 5070 Ti", "Iris Xe", "default"].map(gpuTier), [1, 2, 2, 3, 3, 4, 0, null]);
  assert.deepEqual(["i5-12450H", "AMD Ryzen 7-250", "Intel Core Ultra 9-290HX+", "AMD Ryzen AI 7 350", "Intel® Core™ i7 13650HX", "Intel® Core™ 5 210H", "Apple M5"].map(cpuClass), [5, 7, 9, 7, 7, 5, null]);
  assert.equal(gb("1 TB"), 1024);
  assert.deepEqual(zoommerNameSpecs("Lenovo Legion 5 Oled 83Q7000QRK, AMD Ryzen 7-250, Nvidia GeForce RTX 5060 8GB, 32GB RAM SSD 1TB, Free Dos, Laptop"),
    { cpu: "AMD Ryzen 7-250", gpu: "RTX 5060 8GB", ram: "32GB", storage: "1TB" });

  // The owner's anchor: our Legion 5 at 4000 against Zoommer's at 4999 is a match.
  const ours = { brand: "Lenovo", name: "Lenovo Legion 5 RTX 5060", price: 4000, cpu: "Ryzen 7 260", gpu: "RTX 5060", ram: "32GB", storage: "1TB", screen: '15.1"', year: THEIR_YEAR - 1 };
  const z = { brand: "Lenovo", name: "Lenovo Legion 5 Oled 83Q7000QRK", price: 4999, cpu: "AMD Ryzen 7-250", gpu: "Nvidia GeForce RTX 5060", ram: "32 GB", storage: "1 TB", screen: "15.3 Inches" };
  assert.equal(whyNot(ours, z), null);
  assert.equal(distance(ours, z).toFixed(1), "0.7"); // half a year step plus 0.2 inch
  assert.equal(whyNot(ours, { ...z, price: 4499 }), "gap"); // 499 cheaper is not enough
  assert.equal(whyNot(ours, { ...z, gpu: "RTX 5050" }), "gpu");
  assert.equal(whyNot(ours, { ...z, name: "Lenovo LOQ 15" }), "family");
  assert.equal(whyNot(ours, { ...z, cpu: "Ryzen 5 220" }), null); // one CPU step is allowed...
  assert.equal(whyNot(ours, { ...z, cpu: "Ryzen 5 220", ram: "16GB", storage: "512GB" }), "distance"); // ...but it adds up
  assert.equal(whyNot(ours, { ...z, screen: "17.3" }), "screen");
  assert.equal(pageSpecs([{ specifications: [{ specificationName: "Graphic Processor", specificationMeaning: "default" }] }]).gpu, "");
  console.log("competitor-prices check ok");
}

if (process.argv.includes("--check")) check();
else await main(process.argv.includes("--dry"));
