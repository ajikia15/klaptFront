// Run: node --experimental-strip-types src/server/laptops.check.ts
import assert from "node:assert/strict";
import type { LaptopT } from "@/interfaces/laptopT";

process.env.DB_PATH = ":memory:"; // set before db.server.ts opens the file
const L = await import("./laptops.server.ts");
const { db } = await import("./db.server.ts");

// buildWhere: parameterized, tags matched as whole items, booleans as 0/1.
const w = L.buildWhere({ term: "x'; DROP", tag: ["gam'ing"], isCertified: [true], brand: ["A", "B"] });
assert.equal(
  w.sql,
  `WHERE instr(lower(title), lower(?)) > 0 AND "brand" IN (?, ?) AND instr(',' || tag || ',', ?) > 0 AND "isCertified" IN (?)`,
);
assert.deepEqual(w.params, ["x'; DROP", "A", "B", ",gam'ing,", 1]);
assert.equal(L.buildWhere({}).sql, "");

db.prepare(`INSERT INTO "user" (id, username, email, password) VALUES (1, 'u', 'u@x', 'h')`).run();
const base = {
  title: "Base", price: 1000, shortDesc: "s", model: "m", graphicsType: "Dedicated", gpuBrand: "NVIDIA",
  gpuModel: "RTX", vram: "8GB", backlightType: "RGB", processorBrand: "Intel", processorModel: "i7", cores: 8,
  threads: 16, ram: "16GB", ramType: "DDR5", storageType: "SSD", storageCapacity: "1TB", screenSize: "15.6",
  screenResolution: "1080p", refreshRate: "144Hz", weight: "2kg", year: 2023, description: { en: "d" },
  images: ["i"], condition: "new", stockStatus: "in stock", userId: 1, isCertified: false,
} satisfies Partial<LaptopT>;
L.insertLaptop({ ...base, title: "Asus Gamer", brand: "Asus", tag: ["gaming", "budget"], isCertified: true });
L.insertLaptop({ ...base, title: "Dell Work", brand: "Dell", tag: ["gaming-pro"], price: 2000 });
L.insertLaptop({ ...base, title: "Dell Gamer", brand: "Dell", tag: ["gaming"], year: 2024 });

// tag "gaming" must not match "gaming-pro"; term is case-insensitive.
assert.deepEqual(L.searchLaptops({ tag: ["gaming"] }, 1, 20).data.map((l) => l.title), ["Asus Gamer", "Dell Gamer"]);
assert.equal(L.searchLaptops({ term: "dell" }, 1, 20).total, 2);
const p2 = L.searchLaptops({}, 2, 2);
assert.deepEqual([p2.total, p2.page, p2.limit, p2.pageCount, p2.data.length], [3, 2, 2, 2, 1]);
assert.equal(L.searchLaptops({ year: [2024], minPrice: 500, maxPrice: 1500 }, 1, 20).total, 1);
assert.equal(L.searchLaptops({ isCertified: [true] }, 1, 20).data[0].title, "Asus Gamer");

const opt = <T,>(opts: { value: T; disabled: boolean }[], v: T) => opts.find((o) => o.value === v)!.disabled;

// No filters: everything enabled.
let o = L.getFilterOptions({});
assert.deepEqual(o.brands, [{ value: "Asus", disabled: false }, { value: "Dell", disabled: false }]);
assert.deepEqual(o.tags.map((t) => t.value), ["budget", "gaming", "gaming-pro"]);
assert.deepEqual(o.isCertifiedValues.map((t) => t.value), [true, false]);
assert.deepEqual(o.years.map((t) => t.value), ["2023", "2024"]);
assert.deepEqual(o.priceRange, { min: 1000, max: 2000 });

// brand=Asus selected: Dell stays enabled (alternative in same field), incompatible values elsewhere are disabled.
o = L.getFilterOptions({ brand: ["Asus"] });
assert.equal(opt(o.brands, "Dell"), false);
assert.equal(opt(o.years, "2024"), true);
assert.equal(opt(o.tags, "gaming-pro"), true);
assert.equal(opt(o.tags, "budget"), false);
assert.equal(opt(o.isCertifiedValues, false), true);

// Selected values stay enabled even when the rest of the filters exclude them.
o = L.getFilterOptions({ year: [2024], tag: ["budget"] });
assert.equal(opt(o.years, "2024"), false);
assert.equal(opt(o.tags, "budget"), false);

// update / delete round-trip, favorites cleaned up.
assert.equal(L.updateLaptop(1, { price: 999, tag: ["x"] }).price, 999);
assert.deepEqual(L.findLaptop(1)!.tag, ["x"]);
db.prepare("INSERT INTO favorite (userId, laptopId) VALUES (1, 1)").run();
L.deleteLaptop(1);
assert.equal(L.findLaptop(1), null);
assert.equal((db.prepare("SELECT COUNT(*) AS n FROM favorite").get() as { n: number }).n, 0);

console.log("laptops.check ok");
