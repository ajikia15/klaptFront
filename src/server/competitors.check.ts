// Run: node --experimental-strip-types src/server/competitors.check.ts
import assert from "node:assert/strict";

process.env.DB_PATH = ":memory:"; // set before db.server.ts opens the file
const C = await import("./competitors.server.ts");
const { run, one } = await import("./db.server.ts");

await run(`INSERT INTO "user" (id, username, email, password) VALUES (1, 'u', 'u@x', 'h')`);
await run(
  `INSERT INTO laptop (id, status, title, price, shortDesc, brand, model, graphicsType, gpuBrand, gpuModel, vram, backlightType, processorBrand,
   processorModel, cores, threads, ram, ramType, storageType, storageCapacity, screenSize, screenResolution, refreshRate, weight, year, condition, tag, images)
   VALUES (101, 'approved', 'Lenovo Legion 5 RTX 5060', 4000, 's', 'Lenovo', 'Legion 5', 'Dedicated', 'NVIDIA', 'RTX 5060', '8GB', 'RGB', 'AMD',
   'Ryzen 7 260', 8, 16, '32GB', 'DDR5', 'SSD', '1TB', '15.1"', '2560x1600', '165Hz', '1.9', 2025, 'like-new', 'gaming', '/laptops/legion-5.webp')`,
);
const offer = (product: string, shop: string, price: number) =>
  run(
    `INSERT INTO competitor_offers (laptop_id, shop, product_id, name, specs, price, url, distance, checked_at) VALUES (101, ?, ?, 'Legion 5', '{"cpu":"Ryzen 7 250"}', ?, 'https://x', 0.7, '2026-12-05')`,
    shop, product, price,
  );
const listing = async () => one(`SELECT competitorShop AS shop, competitorPrice AS price FROM laptop WHERE id = 101`);
await offer("55231", "Zoommer", 4999);
await offer("47585", "Alta", 4499);

// Nothing reaches the listing until an offer is approved.
assert.deepEqual({ ...(await listing()) }, { shop: "", price: null });
const [o] = (await C.listOffers()).filter((x) => x.shop === "Zoommer");
assert.equal(o.status, "pending");
assert.equal(o.specs.cpu, "Ryzen 7 250");
assert.equal(o.laptop.specs.cpu, "Ryzen 7 260");
assert.equal(o.laptop.image, "/laptops/legion-5.webp");

// Approve writes shop and price onto the listing.
await C.decideOffer(o.id, "approve");
assert.deepEqual({ ...(await listing()) }, { shop: "Zoommer", price: 4999 });

// Approving another replaces it.
const alta = (await C.listOffers()).find((x) => x.shop === "Alta")!;
await C.decideOffer(alta.id, "approve");
assert.deepEqual({ ...(await listing()) }, { shop: "Alta", price: 4499 });
assert.equal((await C.listOffers()).find((x) => x.id === o.id)!.status, "replaced");

// Rejecting the shown one clears the listing; rejecting a pending one leaves it alone.
await C.decideOffer(alta.id, "reject");
assert.deepEqual({ ...(await listing()) }, { shop: "", price: null });
await offer("1", "Zoommer", 5200);
await C.decideOffer(o.id, "approve");
const fresh = (await C.listOffers()).find((x) => x.price === 5200)!;
await C.decideOffer(fresh.id, "reject");
assert.deepEqual({ ...(await listing()) }, { shop: "Zoommer", price: 4999 });

console.log("competitors check ok");
