// Dev only: fill ebay_deals with the 4 Dec 2026 deals (claude-ctx homelab/docs/EBAY-DEALS-2026-12-04.md)
// so /admin/deals has something to show. In production the ebaywatch scanner writes this table.
// Run against a local file DB: TURSO_DATABASE_URL=file:local.db node scripts/seed-deals.mjs
// Re-runnable: replaces these rows and clears their actions. Photos are Kaido's own stand-ins, not eBay's.
import { createClient } from "@libsql/client";

const db = createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN });
const now = Math.floor(Date.now() / 1000);
const daysAgo = (d) => new Date(Date.now() - d * 86_400_000).toISOString();

// [item, pile, name, specs, gpu, kind, best_offer, ask, send, total, cap, median, discount, admits, flags, seller, listed days ago, photo]
const DEALS = [
  ["377700760217", "offer", "Acer Nitro V 15 · RTX 4050", "i5 · 16GB · 512GB · used", "RTX 4050", "BIN", 1, 650, 480, 490, 490, 938, 0.48, "Generic description, established reseller.", ["98.8% · 237 reviews"], "98.8% (237)", 1, "/laptops/nitro-v-15.webp"],
  ["940120380151", "offer", "MSI Thin 15 · RTX 4060", "i5-13420H · 16GB · 512GB · used", "RTX 4060", "BIN", 1, 800, 570, 593, 600, 983, 0.4, "Charger only if it's in the photos; ask.", ["100% · 2,658 reviews"], "100% (2658)", 9, "/laptops/katana.webp"],
  ["287756451357", "offer", "MSI Cyborg 15 · RTX 5050", "i5-13420H · 16GB · 512GB · used", "RTX 5050", "BIN", 1, 800, 610, 640, 640, 1039, 0.38, "No description.", ["95.8% · 26 reviews"], "95.8% (26)", 9, ""],
  ["800856689081", "ask", "ASUS TUF Dash F15 · RTX 3060", "i7-11370H · 16GB · NVMe · used", "RTX 3060", "BIN", 1, 580, 460, 475, 480, 961, 0.51, "Normal cosmetic wear, 9 photos.", ["New seller · 0 reviews", "Ask for a proof photo"], "0.0% (0)", 34, "/laptops/tuf-f15.webp"],
  ["860039332489", "ask", "Lenovo Legion 15 · RTX 3060", "i5-11400H · 16GB · 512GB · used", "RTX 3060", "BIN", 1, 600, 480, 480, 480, 899, 0.47, "13 photos, no description.", ["1 review", "Ask for a proof photo"], "100.0% (1)", 52, "/laptops/legion-5.webp"],
  ["198839403172", "over", "ASUS Zephyrus G16 · RTX 4060", "i7-13620H · 48GB · 512GB · used", "RTX 4060", "BIN", 0, 850, 850, 850, 700, 1286, 0.34, "Crack on the lower body and scuffs. RAM upgraded to 48GB.", ["100% · 244 reviews", "Buy now only"], "100.0% (244)", 2, "/laptops/zephyrus-g14.webp"],
  ["820422364816", "over", "Gigabyte G5 · RTX 4050", "i5-12500H · 16GB · 512GB · used", "RTX 4050", "BIN", 0, 650, 650, 650, 490, 915, 0.29, "Listed as flawless, charger included.", ["99.6% · 5,684 reviews"], "99.6% (5684)", 3, "/laptops/aorus-5.webp"],
];

await db.executeMultiple(`
CREATE TABLE IF NOT EXISTS ebay_deals (item_id TEXT PRIMARY KEY, pile TEXT, name TEXT, specs TEXT, gpu TEXT, kind TEXT, best_offer INTEGER, ask REAL, send REAL, total REAL, cap REAL, median REAL, discount REAL, admits TEXT, flags TEXT, seller TEXT, listed_at TEXT, url TEXT, image_url TEXT, updated_at INTEGER, expires_at INTEGER);
CREATE TABLE IF NOT EXISTS ebay_deal_actions (id INTEGER PRIMARY KEY AUTOINCREMENT, item_id TEXT, action TEXT, reason TEXT, source TEXT, at INTEGER, note TEXT);
`);
for (const [id, pile, name, specs, gpu, kind, bo, ask, send, total, cap, median, disc, admits, flags, seller, age, img] of DEALS) {
  await db.execute({ sql: `DELETE FROM ebay_deal_actions WHERE item_id = ?`, args: [id] });
  await db.execute({
    sql: `INSERT OR REPLACE INTO ebay_deals VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [id, pile, name, specs, gpu, kind, bo, ask, send, total, cap, median, disc, admits, JSON.stringify(flags), seller, daysAgo(age),
      `https://www.ebay.com/itm/${id}`, img, now - 180, now + 48 * 3600],
  });
}
// One expired row: must not show.
await db.execute({
  sql: `INSERT OR REPLACE INTO ebay_deals (item_id, pile, name, ask, send, total, cap, updated_at, expires_at) VALUES ('expired-1', 'offer', 'Expired deal (should not show)', 1, 1, 1, 1, ?, ?)`,
  args: [now - 7200, now - 60],
});
console.log(`seeded ${DEALS.length} deals + 1 expired`);
