// Run: node --experimental-strip-types src/kd/brief.check.ts
import assert from "node:assert/strict";
import type { LaptopT } from "@/interfaces/laptopT";
import { fits, tierOf } from "./brief.ts";

// Real listings (2026-11-30), only the fields fits() reads.
const L = (o: Partial<LaptopT>) => ({ ram: "16GB", storageCapacity: "512GB", processorModel: "i5-12450H", ...o }) as LaptopT;
const nitro = L({ title: "Acer Nitro 5 (2022)", price: 1900, gpuModel: "RTX 3050 Ti", weight: "2.5", screenSize: '15.6"', refreshRate: "144Hz", condition: "new" });
const g14 = L({ title: "Asus ROG Zephyrus G14 (2022)", price: 2700, gpuModel: "RX 6800S", storageCapacity: "1TB", weight: "1.65", screenSize: '14"', refreshRate: "120Hz", condition: "like-new" });
const aorus = L({ title: "Gigabyte Aorus 5 SE4 360Hz", price: 2800, gpuModel: "RTX 3070", ram: "32GB", storageCapacity: "1TB", weight: "2.2", screenSize: '15.6"', refreshRate: "360Hz", condition: "like-new" });
const e15 = L({ title: "Lenovo ThinkPad E15 Gen 2", price: 800, gpuModel: "Iris Xe", ram: "8GB", storageCapacity: "256GB", weight: "1.7", screenSize: '15.6"', refreshRate: "60Hz", condition: "used" });
const slim = L({ title: "Lenovo Legion Slim 5 14 OLED", price: 3400, gpuModel: "RTX 4060", storageCapacity: "1TB", weight: "1.75", screenSize: '14.5"', refreshRate: "120Hz", condition: "like-new" });

assert.equal(tierOf(g14), 2); // AMD counts
assert.equal(tierOf(e15), 0);

// Games: the answer names the games, a card that can't run them says so kindly.
let f = fits(nitro, { use: "game", games: "light", budget: 2000 });
assert.deepEqual(f.checks.slice(0, 2), ["RTX 3050 Ti for Valorant, CS2 and Fortnite", "1,900 ₾ is inside your 2,000 ₾"]);
assert.equal(fits(nitro, { games: "heavy" }).note, "The biggest new games run better on a stronger graphics card");
assert.equal(fits(e15, { games: "light" }).note, "No gaming graphics card");
assert.equal(fits(g14, { games: "heavy" }).checks[0], "RX 6800S for the big new games");

// Work fields.
assert.equal(fits(aorus, { field: "code-heavy" }).checks[0], "32GB RAM for Docker and virtual machines");
assert.equal(fits(nitro, { field: "code-heavy" }).note, "16GB RAM is the minimum for heavy dev tools");

// Carry, size, screen, condition.
f = fits(g14, { carry: "daily", size: "small" });
assert.ok(f.checks.includes("1.65 kg, easy in a backpack") && f.checks.includes("14-inch, compact"), String(f.checks));
assert.equal(fits(nitro, { carry: "daily" }).note, "2.5 kg is a lot to carry every day");
assert.ok(fits(aorus, { refresh: "fast" }).checks.includes("360Hz screen, smooth for fast games"));
assert.equal(fits(nitro, { refresh: "fast" }).note, "144Hz screen, smooth but not the fastest");
assert.ok(fits(slim, { picture: "rich" }).checks.includes("OLED screen"));
assert.equal(fits(e15, { condition: "new" }).note, "Used, not new");
assert.equal(fits(nitro, { size: "big" }).note, '15.6-inch, not the big size you asked for');

// A parent's answers: Roblox needs no gaming card; school words for a child.
assert.equal(fits(nitro, { who: "child", games: "kids" }).checks[0], "RTX 3050 Ti for Roblox, Minecraft and Fortnite");
assert.equal(fits(e15, { who: "child", games: "kids" }).note, "Roblox and Minecraft run on it; a graphics card plays them smoother");
assert.equal(fits(e15, { who: "child", field: "office" }).checks[0], "Plenty for homework, online lessons and YouTube");

// What matters most.
assert.ok(fits({ ...slim, year: 2023 }, { priority: "years" }).checks.includes("16GB RAM, from 2023: room to grow"));
assert.equal(fits({ ...e15, year: 2021 }, { priority: "years" }).note, "From 2021, with 8GB RAM: a newer one lasts longer");
assert.equal(fits(e15, { priority: "fast" }).note, "8GB RAM slows down with many apps open");

// Never more than three checks, whatever they said.
assert.ok(fits(g14, { games: "mid", budget: 3000, carry: "daily", size: "small", refresh: "smooth", condition: "like-new" }).checks.length <= 3);
console.log("brief.check ok");
