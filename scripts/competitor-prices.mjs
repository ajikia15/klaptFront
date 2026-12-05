// Competitor prices, one run: reads every big Georgian electronics shop's laptop catalogue (in and out of stock), finds the
// closest new laptop for each of our new and like-new listings, and saves it to competitor_offers for the owner to approve
// on /admin/prices. It never writes to a listing: only approving on /admin/prices sets competitorShop/competitorPrice.
// How each shop is read, and its traps: claude-ctx projects/kaido/docs/competitor-prices.md.
// The matching rule (closest model, at least 500 ₾ cheaper): claude-ctx projects/kaido/plans/competitor-price-comparison.md.
//
// Run:   TURSO_DATABASE_URL=... TURSO_AUTH_TOKEN=... node scripts/competitor-prices.mjs [--dry] [--shops=ee,kontakt] [--json=out.json]
//        --dry prints the matches and writes nothing. --json saves every shop's whole catalogue. Without TURSO_DATABASE_URL
//        it only reads the catalogues. One request a second per shop (5 s on ee.ge, its Crawl-delay); the shops run side by side.
//        Exits 1 when any shop failed; the others are still read and saved.
// Check: node scripts/competitor-prices.mjs --check   (parsing and matching, no network, no DB)
//
// Adding a shop = one entry in SHOPS: list() returns its whole laptop catalogue as item()s; details(it), optional, reads one
// product page for the specs and stock the list lacks, and runs only for the few laptops that could match one of ours.
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { promisify } from "node:util";
import { execFile as execFileCb } from "node:child_process";

const execFile = promisify(execFileCb);

const MIN_GAP = 500; // ₾ we must be cheaper by (owner, 2026-12-05)
const MAX_DISTANCE = 3;
const THEIR_YEAR = new Date().getFullYear(); // ponytail: their stock is new, so it counts as this year's model
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const NOW = new Date().toISOString();

// Must stay identical to the table in src/server/db.server.ts (either side may create it first).
export const SCHEMA = `CREATE TABLE IF NOT EXISTS competitor_offers (id INTEGER PRIMARY KEY AUTOINCREMENT, laptop_id INTEGER NOT NULL, shop TEXT NOT NULL, product_id TEXT NOT NULL, name TEXT NOT NULL, specs TEXT NOT NULL DEFAULT '{}', price INTEGER NOT NULL, url TEXT NOT NULL, distance REAL, status TEXT NOT NULL DEFAULT 'pending', checked_at TEXT NOT NULL, decided_at TEXT, UNIQUE (laptop_id, shop, product_id))`;

// ---- Parsing (shared by every shop and our listings) ----

const lower = (s) => String(s ?? "").toLowerCase().replace(/[®™]/g, "");
// Longest first where one name contains another ("legion 5 pro" before "legion 5").
const FAMILIES = ["legion pro 5", "legion pro 7", "legion slim 5", "legion slim 7", "legion 5 pro", "legion 5", "legion 7", "legion 9", "loq",
  "ideapad gaming", "rog strix scar", "rog strix", "zephyrus", "tuf", "katana", "cyborg", "gf63", "thin", "bravo", "sword", "vector", "raider",
  "stealth", "nitro v", "nitro 5", "nitro", "helios neo", "helios 300", "helios", "victus", "omen", "aorus", "blade"];
// A family's direct successor, so our older model meets their current one (plan, section 1).
const SUCCESSOR = { "nitro 5": "nitro v", nitro: "nitro v", "helios 300": "helios neo", "legion 5 pro": "legion pro 5", gf63: "thin" };
export function family(name) {
  const s = lower(name).replace(/\bnitro\s*v(?=\d)/, "nitro v "); // Kontakt writes "Nitro V16"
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
// 3/5/7/9 from "i7-13620H", "Ryzen 7-250", "Core Ultra 9-290HX", "Ryzen AI 7 350", "Core 5 210H", "R5-7430U", "U7-255U", "iCore5-210H".
export function cpuClass(s) {
  const m = lower(s).match(/(?:\bi|\bicore\s*|core\s*(?:ultra\s*x?)?|ultra\s*x?|ryzen\s+(?:ai\s+)?|\br|\bu)([3579])(?!\d)/);
  return m ? +m[1] : null;
}
const num = (s) => {
  const m = String(s ?? "").replace(",", ".").match(/(\d+(?:\.\d+)?)/);
  return m ? +m[1] : null;
};
export const gb = (s) => {
  const m = String(s ?? "").match(/(\d+(?:\.\d+)?)\s*(TB|GB)/i);
  return m ? +m[1] * (/tb/i.test(m[2]) ? 1024 : 1) : null;
};
const decode = (s) => String(s ?? "").replace(/&quot;|&#0?39;&#0?39;|''|”|″/g, '"').replace(/&amp;/g, "&").replace(/&#0?39;/g, "'").trim();
const price = (s) => {
  const n = Number(String(s ?? "").replace(/[\s₾]/g, "").replace(/,(\d{2})$/, ".$1").replace(/,/g, ""));
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
};

// Distance (plan, section 1): 0 = same specs; over MAX_DISTANCE is too loose to show.
export function distance(ours, theirs) {
  const steps = Math.abs(cpuClass(ours.cpu) - cpuClass(theirs.cpu)) / 2;
  return 2 * steps + Math.abs(Math.log2(gb(ours.ram) / gb(theirs.ram))) + Math.abs(Math.log2(gb(ours.ssd) / gb(theirs.ssd)))
    + 0.5 * Math.abs(ours.year - THEIR_YEAR) + Math.abs(num(ours.screen) - num(theirs.screen));
}
// null when it's a match, otherwise why not. ours/theirs: { brand, name, cpu, gpu, ram, ssd, screen, price, year? }.
export function whyNot(ours, theirs) {
  if (lower(ours.brand) !== lower(theirs.brand)) return "brand";
  if (!family(ours.name) || family(ours.name) !== family(theirs.name)) return "family";
  const g = gpuTier(ours.gpu);
  if (g === null || g !== gpuTier(theirs.gpu)) return "gpu";
  const a = cpuClass(ours.cpu), b = cpuClass(theirs.cpu);
  if (!a || !b || Math.abs(a - b) > 2) return "cpu";
  if (theirs.price - ours.price < MIN_GAP) return "gap";
  if (!gb(theirs.ram) || !gb(theirs.ssd) || !num(theirs.screen)) return "specs";
  if (Math.abs(num(ours.screen) - num(theirs.screen)) > 1) return "screen";
  if (distance(ours, theirs) > MAX_DISTANCE) return "distance";
  return null;
}

// Specs a shop's name gives away. Zoommer: "Lenovo Legion 5 Oled 83Q7000QRK, AMD Ryzen 7-250, Nvidia GeForce RTX 5060 8GB, 32GB RAM SSD 1TB";
// Kontakt: "Lenovo Legion 5 15.1 OLED 165Hz INTEL i7-13650HX, 16GB, 512GB, RTX 5050 8GB"; Megatechnica: "Lenovo LOQ 83JG009VRK (R7 250/RTX5050/16GB/512GB)".
const RAMS = [4, 8, 12, 16, 18, 24, 32, 36, 48, 64, 96, 128];
export function nameSpecs(name) {
  let s = decode(name);
  const g = s.match(/\bN?(RTX|GTX|RX)\s*-?(\d{3,4}M?)(\s*Ti)?\b(?:[\s-]*\d+\s*GB(?:\s*GDDR\w*)?)?/i); // its VRAM isn't RAM
  if (g) s = s.replace(g[0], " ");
  const sizes = [...s.matchAll(/(\d+)\s*(TB|GB)\b/gi)].map((m) => ({ at: m.index, gb: gb(m[0]) }));
  const r = sizes.find((x) => RAMS.includes(x.gb));
  const d = sizes.find((x) => x.gb >= 128 && x !== r && (!r || x.at > r.at));
  const ram = r?.gb ?? +(s.match(/\/\s*(8|12|16|24|32|64)\s*\//)?.[1] ?? 0); // "(U5-226V/16/512)"
  const ssd = d?.gb ?? +(s.match(/\/\s*(256|512|1024|2048)\s*\)/)?.[1] ?? 0);
  const cpu = s.match(/\b(?:i[3579]-?\s?\d{4,5}\w*|(?:core\s*)?ultra\s*[3579][\s-]*\d{3}\w*|icore\s*[3579][\s-]*\d{3}\w*|core\s*[3579][\s-]+\d{3}\w*|u[3579]-\d{3}\w*|(?:amd\s*)?ryzen\s*(?:ai\s*)?[3579][\s-]*(?:pro\s*)?\d{2,4}\w*|r[3579][\s-]+\d{2,4}\w*)/i)?.[0] ?? "";
  // A bare whole number is a screen only before a resolution: "Vivobook 15 OLED" is a model name, "14 WUXGA" and "15.1 OLED" are screens.
  const screen = (s.match(/(?<![\d.])(1[0-8](?:[.,]\d)?)\s*(?:"|inch|-inch|\s(?:FHD|WUXGA|WQXGA|QHD|UHD|2K|3K|2\.5K|WQHD|HD)\b)/i)
    ?? s.match(/(?<![\d.])(1[0-8][.,]\d)\s(?:OLED|AG|IPS|LUMINA)\b/i))?.[1] ?? "";
  return {
    cpu,
    gpu: g ? `${g[1].toUpperCase()} ${g[2]}${g[3] ? " Ti" : ""}` : (s.match(/\b(?:intel\s+(?:iris\s*xe|arc|uhd)?\s*graphics|iris\s*xe|(?:amd\s+)?radeon(?:\s+\w+)?\s+graphics)\b/i)?.[0] ?? ""),
    ram: ram ? `${ram}GB` : "",
    ssd: ssd ? (ssd >= 1024 ? `${ssd / 1024}TB` : `${ssd}GB`) : "",
    screen: screen.replace(",", "."),
  };
}

// Specs from a product page's specificationGroup (Zoommer, Alta and ee.ge run the same shop platform, with different field names).
export function pageSpecs(groups) {
  const s = Object.fromEntries((groups ?? []).flatMap((g) => g.specifications).map((x) => [x.specificationName?.trim(), x.specificationMeaning]));
  const gpu = s["Graphics processor"] ?? s["Graphic Processor"];
  return {
    cpu: s["Central processor"] ?? [s["Type of Processor/Chipset"] ?? s["Processor Model"], s["Processor"] ?? s["Processor Model Number"]].filter(Boolean).join(" "),
    gpu: gpu === "default" ? "" : (gpu ?? ""),
    ram: s["RAM"] ?? "",
    ssd: s["Internal memory"] ?? s["SSD"] ?? "",
    screen: String(s["Screen size"] ?? s["Diagonal"] ?? s["Screen Size"] ?? "").replace(",", "."),
    resolution: s["Resolution"] ?? s["Screen Resolution"] ?? "",
    refresh: s["Refresh rate"] ?? s["Refresh Rate"] ?? "",
    panel: s["Screen type"] ?? s["Screen/Panel Type"] ?? s["Display Technology"] ?? "",
  };
}

// One shape for every shop. price is null only where a shop hides it (Kontakt shows "------ ₾" on sold-out laptops).
// stock is "unknown" only where the list doesn't say (Megatechnica); its product page (details) does.
const STOCK = ["in stock", "out of stock", "unknown"];
function item(shop, x) {
  const fromName = nameSpecs(x.name);
  const name = decode(x.name).replace(/^(?:notebook|ნოუთბუქი)\s+/i, "");
  const pick = (k) => (x[k] ? String(x[k]) : fromName[k]); // the shop's own spec field beats the name
  return {
    shop, id: String(x.id), name, brand: x.brand || name.split(/\s+/)[0],
    cpu: pick("cpu"), gpu: pick("gpu"), ram: pick("ram"), ssd: pick("ssd"), screen: pick("screen"),
    resolution: x.resolution ?? "", refresh: x.refresh ?? "", panel: x.panel ?? "",
    price: typeof x.price === "number" ? Math.round(x.price) : price(x.price), stock: x.stock, url: x.url, checkedAt: NOW,
  };
}
// Fails loudly when a shop changes its format: too few laptops, prices that aren't numbers, missing links or stock.
export function selfCheck(min, items) {
  if (items.length < min) throw new Error(`only ${items.length} laptops (expected at least ${min}): the page or API format probably changed`);
  const bad = items.filter((x) => !x.name || !/^https:\/\//.test(x.url) || !STOCK.includes(x.stock)
    || (x.price === null ? x.stock !== "out of stock" : !(x.price >= 100 && x.price <= 100000)));
  if (bad.length) throw new Error(`${bad.length} laptops without a sane price, name, link or stock, e.g. ${JSON.stringify(bad[0])}`);
}

// ---- Network ----

// curl, not fetch: Alta's Cloudflare returns 403 to Node's TLS fingerprint (fetch and https alike) but lets curl through.
const DELAY = { "ee.ge": 5000 }; // robots.txt Crawl-delay; every other shop gets one request a second
const nextAt = {};
export const requests = {};
async function get(url, json) {
  const host = new URL(url).hostname.replace(/^www\./, "");
  const at = Math.max(Date.now(), nextAt[host] ?? 0);
  nextAt[host] = at + (DELAY[host] ?? 1000);
  await new Promise((r) => setTimeout(r, at - Date.now()));
  requests[host] = (requests[host] ?? 0) + 1;
  const args = ["-sSfL", "--max-time", "30", "-A", UA, "-H", "Accept-Language: en", url];
  if (json) args.push("-H", "Content-Type: application/json", "--data", JSON.stringify(json));
  return (await execFile("curl", args, { maxBuffer: 50e6 })).stdout;
}
const nextData = async (url) => {
  const m = (await get(url)).match(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s);
  if (!m) throw new Error(`no __NEXT_DATA__ in ${url}`);
  return JSON.parse(m[1]).props.pageProps;
};
const filled = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v)); // a product page's blanks don't erase the list's values
// Product page on the Zoommer/Alta/ee.ge platform: full specs, the real price and real stock.
async function platformDetails(it) {
  const p = (await nextData(it.url)).initialProductData.product;
  const inStock = "storageQuantity" in p ? p.storageQuantity > 0 : p.isInStock;
  return { ...it, ...filled(pageSpecs(p.specificationGroup)), price: Math.round(p.price), stock: STOCK[inStock ? 0 : 1] };
}

// ---- Shops ----

// Alta's listing shows 16 laptops and ignores ?page=, but it sorts by price (?sorting=price_up) and takes ?priceFrom=, so each
// page starts at the last page's top price (inclusive: a price shared across two pages is read twice, then de-duplicated).
const ALTA = "https://alta.ge/en/computers-accessories/laptop-c34s?sorting=price_up";
async function altaList() {
  const found = new Map();
  let from = 0, total = 0;
  for (let n = 0; n < 40; n++) {
    const L = (await nextData(`${ALTA}${from ? `&priceFrom=${from}` : ""}`)).initialListingData;
    if (!n) total = L.productsCount;
    for (const p of L.products) found.set(p.id, p);
    if (!L.hasNextPage || !L.products.length) break;
    const top = Math.max(...L.products.map((p) => p.price));
    if (top <= from) console.warn(`  alta: more than 16 laptops at ${from} ₾, some skipped`);
    from = Math.max(Math.ceil(top), from + 1);
  }
  if (found.size < total) console.warn(`  alta: found ${found.size} of ${total} laptops`);
  return [...found.values()].map((p) => item("Alta", {
    id: p.id, name: p.name, brand: p.brandName, price: p.price, url: `https://alta.ge/en/${p.route}`,
    stock: STOCK[p.storageQuantity > 0 ? 0 : 1], // units in stock; the JSON-LD says InStock regardless
  }));
}

// ee.ge: the same platform as Alta, but its listing does page with ?page=N (16 a page). Names carry no specs.
async function eeList() {
  const found = new Map();
  let total = Infinity;
  for (let page = 1; found.size < total && page <= 30; page++) {
    const L = (await nextData(`https://ee.ge/en/laptops-c58t${page > 1 ? `?page=${page}` : ""}`)).initialListingData;
    total = L.productsCount;
    const fresh = L.products.filter((p) => !found.has(p.id));
    if (!fresh.length) break; // past the end, or ?page= stopped working (then the self-check or the count below tells)
    for (const p of fresh) found.set(p.id, p);
  }
  if (found.size < total) console.warn(`  ee: found ${found.size} of ${total} laptops`);
  return [...found.values()].map((p) => item("Elit Electronics", {
    id: p.id, name: p.name, brand: p.brandName, price: p.price, url: `https://ee.ge/en/${p.routeEn ?? p.route}`, stock: STOCK[p.storageQuantity > 0 ? 0 : 1],
  }));
}

// Metromart (Odoo): the category page lists only product ids; each card's name, price, specs and Buy button come from a
// JSON-RPC call per product (/render-category-product-frame), as the shop's own page does. Paging is /page/N (robots.txt bans "?").
async function metromartList() {
  const ids = [];
  let total = Infinity;
  for (let page = 1; ids.length < total && page <= 10; page++) {
    const h = await get(`https://metromart.ge/shop/category/Laptops-716${page > 1 ? `/page/${page}` : ""}`);
    total = +(h.match(/id="productsCount"[^>]*>\s*(\d+)/)?.[1] ?? 0);
    const fresh = [...h.matchAll(/product-id="(\d+)"/g)].map((m) => m[1]).filter((id) => !ids.includes(id));
    if (!fresh.length) break;
    ids.push(...fresh);
  }
  const out = [];
  for (const id of ids) {
    const r = JSON.parse(await get("https://metromart.ge/render-category-product-frame", { jsonrpc: "2.0", method: "call", params: { product_id: +id, view_mode: "grid" }, id: 1 }));
    const h = r.result?.html ?? "";
    const opt = Object.fromEntries([...h.matchAll(/product-options__lbl-i">\s*(.*?)\s*<\/div>.*?product-options__value-i">\s*(.*?)\s*<\/div>/gs)].map((m) => [m[1], decode(m[2])]));
    out.push(item("Metromart", {
      id, name: h.match(/data-product-info">([^<]*)/)?.[1], brand: h.match(/data-product-brand">([^<]*)/)?.[1],
      price: h.match(/data-product-price">([^<]*)/)?.[1], url: `https://metromart.ge${h.match(/href="(\/shop\/product\/[^"?]+)/)?.[1]}`,
      stock: STOCK[/class="btn btn-default btn-xs a-submit"/.test(h) ? 0 : 1], // sold out shows "notify me" instead of Buy
      cpu: [opt["CPU"], opt["CPU Model"]].filter(Boolean).join(" "), gpu: opt["Graphics Adapter Model"], ram: opt["Memory (RAM)"],
      ssd: opt["HDD/SSD/Flash Capacity"], screen: opt["Display Diagonal"], resolution: opt["Display Resolution"], refresh: opt["Screen Refresh Rate"], panel: opt["Backlighting Type"],
    }));
  }
  return out;
}

// Kontakt (Magento, Cloudflare blocks its GraphQL): server-rendered category pages of 20, ?p=N. Names carry the specs.
async function kontaktList() {
  const found = new Map();
  for (let page = 1; page <= 20; page++) {
    const h = await get(`https://kontakt.ge/kompiuteruli-teknika/leptopebi${page > 1 ? `?p=${page}` : ""}`);
    const cards = h.split('<div class="prodItem product-item"').slice(1).map((b) => ({
      id: b.match(/^\s*id="(\d+)"/)?.[1], name: b.match(/class="prodItem__title">([^<]*)/)?.[1], url: b.match(/<a href="(https:\/\/kontakt\.ge\/[^"]+)"[^>]*class="prodItem__img/)?.[1],
      price: b.match(/prodItem__prices[^>]*>\s*<strong>\s*(?:<i>[^<]*<\/i>)?\s*(?:<b>)?\s*([\d\s,.]+)₾/)?.[1] ?? null, // "------ ₾" when sold out
      stock: STOCK[/class="prodItem__addCart tocart"/.test(b) ? 0 : 1],
    }));
    const fresh = cards.filter((c) => c.id && !found.has(c.id));
    if (!fresh.length) break; // a page past the end shows page 1 again
    for (const c of fresh) found.set(c.id, c);
    if (cards.length < 20) break;
  }
  return [...found.values()].map((c) => item("Kontakt", c));
}

// Megatechnica (Laravel): every laptop on one server-rendered page. Names carry most specs; the product page has the rest,
// and the only stock signal: the list shows a buy button on sold-out laptops too.
async function megatechnicaList() {
  const h = await get("https://www.megatechnica.ge/ka/leptopebi");
  return h.split('<li itemprop="itemListElement"').slice(1).map((b) => item("Megatechnica", {
    id: b.match(/\/product\/(\d+)\//)?.[1], name: b.match(/itemprop="name">([^<]*)/)?.[1], url: b.match(/class="link" href="([^"]+)"/)?.[1],
    price: b.match(/class="price">([^<]*)/)?.[1], stock: "unknown",
  }));
}
// Its JSON-LD is wrong twice (the old, crossed-out price; InStock on sold-out laptops): read the page's price, spec table and
// microdata availability (next to "მარაგში არ არის") instead.
export function megatechnicaPage(h) {
  const t = Object.fromEntries([...h.matchAll(/<t[hd][^>]*>\s*([^<]+?)\s*<\/t[hd]>\s*<t[hd][^>]*>\s*([^<]+?)\s*<\/t[hd]>/g)].map((m) => [m[1], decode(m[2])]));
  const screen = t["ეკრანი"] ?? "";
  return {
    price: price(h.match(/itemprop="price">([^<]*)/)?.[1]), cpu: t["პროცესორი"] ?? "", gpu: t["ვიდეო ბარათი"] ?? "", ram: t["ოპ. მეხსიერება"] ?? "",
    ssd: t["მყარი დისკი"] ?? "", screen: screen.match(/^\s*(\d+(?:[.,]\d)?)/)?.[1]?.replace(",", ".") ?? "", resolution: screen.match(/\d{3,4}\s*x\s*\d{3,4}/)?.[0] ?? "",
    refresh: screen.match(/\d+\s*Hz/i)?.[0] ?? "", stock: STOCK[/itemprop="availability" href="[^"]*OutOfStock"/.test(h) ? 1 : 0],
  };
}

export const SHOPS = [
  { key: "zoommer", min: 50, details: platformDetails,
    // Every laptop in one call. Its isInStock is always false here and sold-out laptops drop off the list, so listed = in stock;
    // the product page (details) has the real flag.
    list: async () => JSON.parse(await get("https://zoommer.ge/api/proxy/v1/Products/v3?CategoryId=531&Limit=200&Page=1")).products.map((p) =>
      item("Zoommer", { id: p.id, name: p.name, brand: p.brandName, price: p.price, url: `https://zoommer.ge/en/${p.route}`, stock: "in stock" })) },
  { key: "alta", min: 50, list: altaList, details: platformDetails },
  { key: "ee", min: 40, list: eeList, details: platformDetails },
  { key: "metromart", min: 5, list: metromartList },
  { key: "kontakt", min: 10, list: kontaktList },
  { key: "megatechnica", min: 30, list: megatechnicaList, details: async (it) => ({ ...it, ...filled(megatechnicaPage(await get(it.url))) }) },
];
const HOST = { zoommer: "zoommer.ge", alta: "alta.ge", ee: "ee.ge", metromart: "metromart.ge", kontakt: "kontakt.ge", megatechnica: "megatechnica.ge" };

// ---- Run ----

const ourSpecs = (l) => ({
  id: l.id, brand: l.brand, name: l.title, price: l.price, cpu: l.processorModel, gpu: l.gpuModel, ram: l.ram,
  ssd: l.storageCapacity, screen: l.screenSize, year: l.year,
});

async function main(dry, only, jsonPath) {
  const db = process.env.TURSO_DATABASE_URL
    ? (await import("@libsql/client")).createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN })
    : null;
  if (!db) console.log("no TURSO_DATABASE_URL: reading the shops only, no matching");
  const ours = db
    ? (await db.execute(`SELECT * FROM laptop WHERE status = 'approved' AND stockStatus = 'in stock' AND condition IN ('new', 'like-new')`)).rows.map(ourSpecs)
    : [];
  // A laptop is worth a product-page request only if some listing could still match it.
  const could = (c) => c.stock !== "out of stock" && c.price && ours.some((o) => {
    const why = whyNot(o, { ...c, ram: c.ram || "16GB", ssd: c.ssd || "512GB", screen: c.screen || o.screen, gpu: c.gpu || o.gpu, cpu: c.cpu || o.cpu });
    return why === null || why === "distance";
  });

  // Shops run side by side (different hosts); one failing never stops the others.
  const runs = await Promise.all(SHOPS.filter((s) => !only || only.includes(s.key)).map(async (s) => {
    try {
      const all = await s.list();
      selfCheck(s.min, all);
      const items = [];
      for (const it of all) {
        if (!s.details || !could(it)) { items.push(it); continue; }
        try {
          items.push(await s.details(it));
        } catch (e) {
          console.warn(`  ${s.key}: product page failed, ${it.url}: ${e.message}`);
          items.push(it);
        }
      }
      return { s, items };
    } catch (e) {
      return { s, items: [], error: String(e.stderr || e.message).trim().split("\n")[0] }; // curl's own line says 403/404/timeout
    }
  }));

  console.log("\nshop          laptops  in stock  sold out  requests"); // laptops - in stock - sold out = stock unknown (Megatechnica's list)
  const n = (items, st) => items.filter((x) => x.stock === st).length;
  for (const { s, items, error } of runs)
    console.log(`${s.key.padEnd(14)}${[items.length, n(items, "in stock"), n(items, "out of stock"), requests[HOST[s.key]] ?? 0].map((v, i) => String(v).padStart(i ? 10 : 7)).join("")}${error ? `  FAILED: ${error}` : ""}`);
  const theirs = runs.flatMap((r) => r.items);
  if (jsonPath) writeFileSync(jsonPath, JSON.stringify(theirs, null, 1));
  const failed = runs.filter((r) => r.error).length;
  if (!db) return failed;

  const best = [];
  for (const o of ours) {
    const m = theirs
      .filter((t) => t.stock === "in stock" && whyNot(o, t) === null)
      .map((t) => ({ t, d: distance(o, t) }))
      .sort((a, b) => a.d - b.d || a.t.price - b.t.price)[0]; // closest; equally close -> the cheaper one
    if (m) best.push({ o, ...m });
  }
  console.log("");
  for (const { o, t, d } of best)
    console.log(`${o.name} ${o.price} ₾  ->  ${t.shop}: ${t.name} ${t.price} ₾ (distance ${d.toFixed(1)}, ${t.price - o.price} ₾ more)`);
  console.log(`${best.length} matches for ${ours.length} listings`);
  if (dry) return failed;

  await db.execute(SCHEMA);
  const specsOf = (t) => JSON.stringify({ cpu: t.cpu, gpu: t.gpu, ram: t.ram, storage: t.ssd, screen: t.screen, resolution: t.resolution, refresh: t.refresh, panel: t.panel });
  const read = runs.filter((r) => !r.error).map((r) => r.items[0].shop);
  const shops = read.map(() => "?").join(",");
  await db.batch(
    [
      // Undecided offers from earlier runs that aren't today's best are stale; approved and rejected ones stay. A shop that
      // failed today keeps its pending offers, so one bad run doesn't empty the queue.
      ...(read.length ? ours : []).map((o) => {
        const m = best.find((b) => b.o.id === o.id);
        return m
          ? { sql: `DELETE FROM competitor_offers WHERE laptop_id = ? AND status = 'pending' AND shop IN (${shops}) AND NOT (shop = ? AND product_id = ?)`, args: [o.id, ...read, m.t.shop, m.t.id] }
          : { sql: `DELETE FROM competitor_offers WHERE laptop_id = ? AND status = 'pending' AND shop IN (${shops})`, args: [o.id, ...read] };
      }),
      // A new price on an approved offer sends it back for approval: nothing reaches the shop unapproved.
      ...best.map(({ o, t, d }) => ({
        sql: `INSERT INTO competitor_offers (laptop_id, shop, product_id, name, specs, price, url, distance, checked_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT (laptop_id, shop, product_id) DO UPDATE SET name = excluded.name, specs = excluded.specs, url = excluded.url,
              distance = excluded.distance, checked_at = excluded.checked_at,
              status = CASE WHEN status = 'approved' AND price <> excluded.price THEN 'pending' ELSE status END, price = excluded.price`,
        args: [o.id, t.shop, t.id, t.name, specsOf(t), t.price, t.url, Math.round(d * 10) / 10, NOW],
      })),
    ],
    "write",
  );
  console.log(`saved ${best.length} offers to competitor_offers; review them on /admin/prices`);
  return failed;
}

function check() {
  assert.equal(family("Lenovo Legion 5 Oled 83Q7000QRK, AMD Ryzen 7-250"), "legion 5");
  assert.equal(family("Lenovo Legion 5 Pro RTX 3070 Ti"), "legion pro 5");
  assert.equal(family("Lenovo Legion Pro 5 16\" 83NN006GRK"), "legion pro 5");
  assert.equal(family("Lenovo Legion Slim 5 16"), "legion slim 5");
  assert.equal(family("Acer Nitro 5 (2022)"), "nitro v");
  assert.equal(family("Acer Nitro V16 ANV16-42 16.0 WQXGA"), "nitro v");
  assert.equal(family("MSI GF63 Thin RTX 4050"), "thin");
  assert.equal(family("ASUS ROG STRIX SCAR G18 18\""), "rog strix scar");
  assert.equal(family("Apple MacBook Neo 13"), null);
  assert.deepEqual(["RTX 3050 Ti", "RTX 4060", "Nvidia RTX5060", "RTX 3070 Ti", "RX 6800S", "NVIDIA GeForce RTX 5070 Ti", "Iris Xe", "default"].map(gpuTier), [1, 2, 2, 3, 3, 4, 0, null]);
  assert.deepEqual(["i5-12450H", "AMD Ryzen 7-250", "Intel Core Ultra 9-290HX+", "AMD Ryzen AI 7 350", "Intel® Core™ i7 13650HX", "Intel® Core™ 5 210H", "Apple M5",
    "R5-7430U", "U7-255U", "iCore5-210H", "Core5 210H", "RTX 5060"].map(cpuClass), [5, 7, 9, 7, 7, 5, null, 5, 7, 5, 5, null]);
  assert.equal(gb("1 TB"), 1024);

  // Names: each shop's style.
  const ns = (n) => { const x = nameSpecs(n); return [x.cpu, x.gpu, x.ram, x.ssd, x.screen].join(" | "); };
  assert.equal(ns("Lenovo Legion 5 Oled 83Q7000QRK, AMD Ryzen 7-250, Nvidia GeForce RTX 5060 8GB, 32GB RAM SSD 1TB, Free Dos, Laptop"), "AMD Ryzen 7-250 | RTX 5060 | 32GB | 1TB | ");
  assert.equal(ns("Lenovo Legion 5 15.1 OLED 165Hz INTEL i7-13650HX, 16GB, 512GB, RTX 5050 8GB, WIN 11 HOME, Eclipse Black (83LY00XYRK)"), "i7-13650HX | RTX 5050 | 16GB | 512GB | 15.1");
  assert.equal(ns("Acer Nitro V16 ANV16-42 16.0 WQXGA IPS 165HZ IPS R7-260 16GB 1TB NRTX 5060-8GB Black (NH.U1GER.004)"), "R7-260 | RTX 5060 | 16GB | 1TB | 16.0");
  assert.equal(ns("ნოუთბუქი Lenovo LOQ 83JG009VRK (R7 250/RTX5050/16GB/512GB)"), "R7 250 | RTX 5050 | 16GB | 512GB | ");
  assert.equal(ns("ნოუთბუქი HP OmniBook X FLIP D0XT5EA(U5-226V/16/512)OLED Win11"), "U5-226V |  | 16GB | 512GB | ");
  assert.equal(ns("ნოუთბუქი ASUS Vivobook 15 OLED X1503ZA-L1274(i7-12700H/12GB/512)"), "i7-12700H |  | 12GB | 512GB | ");
  assert.equal(ns("Notebook Lenovo Legion 5 15IAX11 15.3&quot; 32GB/1TB (83VK006TRK) - Eclipse Black"), " |  | 32GB | 1TB | 15.3");
  assert.equal(nameSpecs("Asus Vivobook 15 X1504MA-BQ813W, Intel Core 5-320, Intel Graphics, 16GB RAM SSD 512GB").gpu, "Intel Graphics");
  assert.equal(price("4749,99 ₾"), 4750);
  assert.equal(price("------ "), null);
  assert.equal(price("5,199.95"), 5200);

  // Megatechnica's product page: the spec table and the real price (the JSON-LD has the old one).
  const mt = megatechnicaPage(`<th align="left">ეკრანი</th>\n<th align="left">15,6" FHD (1920x1080) 144Hz</th><th>ვიდეო ბარათი</th><th>Nvidia RTX 3050 4GB</th>
    <th>ოპ. მეხსიერება</th><th>16GB DDR5</th><th>მყარი დისკი</th><th>512GB SSD</th><span class="price" itemprop="price">3199</span><link itemprop="availability" href="https://schema.org/InStock" />`);
  assert.deepEqual([mt.screen, mt.resolution, mt.refresh, mt.gpu, mt.ram, mt.ssd, mt.price, mt.stock], ["15.6", "1920x1080", "144Hz", "Nvidia RTX 3050 4GB", "16GB DDR5", "512GB SSD", 3199, "in stock"]);
  assert.equal(megatechnicaPage(`<link itemprop="availability" href="https://schema.org/OutOfStock" />`).stock, "out of stock");

  // The self-check fails loudly.
  const ok = item("Kontakt", { id: 1, name: "Lenovo LOQ 15 i5-12450H 16GB 512GB RTX 4050", price: "2499,99", url: "https://kontakt.ge/x", stock: "in stock" });
  assert.equal(ok.brand, "Lenovo");
  selfCheck(1, [ok, { ...ok, price: null, stock: "out of stock" }, { ...ok, stock: "unknown" }]);
  assert.throws(() => selfCheck(5, [ok]), /only 1 laptops/);
  assert.throws(() => selfCheck(1, [{ ...ok, price: null }]), /sane price/);
  assert.throws(() => selfCheck(1, [{ ...ok, price: NaN }]), /sane price/);

  // The owner's anchor: our Legion 5 at 4000 against Zoommer's at 4999 is a match.
  const ours = { brand: "Lenovo", name: "Lenovo Legion 5 RTX 5060", price: 4000, cpu: "Ryzen 7 260", gpu: "RTX 5060", ram: "32GB", ssd: "1TB", screen: '15.1"', year: THEIR_YEAR - 1 };
  const z = { brand: "Lenovo", name: "Lenovo Legion 5 Oled 83Q7000QRK", price: 4999, cpu: "AMD Ryzen 7-250", gpu: "Nvidia GeForce RTX 5060", ram: "32 GB", ssd: "1 TB", screen: "15.3 Inches" };
  assert.equal(whyNot(ours, z), null);
  assert.equal(distance(ours, z).toFixed(1), "0.7"); // half a year step plus 0.2 inch
  assert.equal(whyNot(ours, { ...z, price: 4499 }), "gap"); // 499 cheaper is not enough
  assert.equal(whyNot(ours, { ...z, gpu: "RTX 5050" }), "gpu");
  assert.equal(whyNot(ours, { ...z, name: "Lenovo LOQ 15" }), "family");
  assert.equal(whyNot(ours, { ...z, cpu: "Ryzen 5 220" }), null); // one CPU step is allowed...
  assert.equal(whyNot(ours, { ...z, cpu: "Ryzen 5 220", ram: "16GB", ssd: "512GB" }), "distance"); // ...but it adds up
  assert.equal(whyNot(ours, { ...z, screen: "17.3" }), "screen");
  assert.equal(pageSpecs([{ specifications: [{ specificationName: "Graphic Processor", specificationMeaning: "default" }] }]).gpu, "");
  assert.equal(pageSpecs([{ specifications: [{ specificationName: "Processor Model", specificationMeaning: "AMD Ryzen 7" }, { specificationName: "Processor Model Number", specificationMeaning: "5825U" }] }]).cpu, "AMD Ryzen 7 5825U");
  console.log("competitor-prices check ok");
}

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
if (process.argv.includes("--check")) check();
else process.exitCode = (await main(process.argv.includes("--dry"), arg("shops")?.split(","), arg("json"))) ? 1 : 0;
