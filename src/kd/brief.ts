// What the shopper told us (taps and answers) and what it means for a laptop: "Why it fits you" lines from listing data
// only (specs/generated/consult-branches.md). Plain TS so `brief.check.ts` can run it.
import type { LaptopT } from "@/interfaces/laptopT";

export type Use = "game" | "school" | "work" | "media" | "any";
export type Field = "code" | "code-heavy" | "office" | "design" | "photo" | "video" | "video-heavy" | "3d" | "music" | "stream";
export type Brief = {
  use?: Use;
  budget?: number;
  also?: "game"; // "and some games after class"
  games?: "kids" | "light" | "mid" | "heavy"; // kids: Roblox, Minecraft (a parent's answer)
  field?: Field;
  carry?: "daily" | "some" | "desk";
  who?: "me" | "child" | "teen" | "senior" | "gift";
  condition?: "new" | "like-new" | "used"; // the least they accept
  size?: "small" | "standard" | "big";
  refresh?: "fast" | "smooth";
  picture?: "rich" | "sharp";
  pain?: string[]; // what bothers them about the laptop they have
  priority?: "price" | "years" | "fast"; // what matters most, for someone who doesn't know specs ("easy to carry" is carry)
};

const money = (n: number) => `${n.toLocaleString("en-US")} ₾`; // ponytail: same as ui.tsx's, kept here so the check runs in node
export const kgOf = (l: LaptopT) => parseFloat(l.weight ?? "") || 0;
export const gbOf = (s: string) => (parseFloat(s) || 0) * (/TB/i.test(s) ? 1000 : 1);
const inchOf = (l: LaptopT) => parseFloat(l.screenSize) || 0;
const hzOf = (l: LaptopT) => parseInt(l.refreshRate) || 0;
// Graphics in three steps, as the stock splits them. AMD counts too: the RX 6800S (Zephyrus G14) sits with the 3070 and 4060.
export const tierOf = (l: LaptopT) => (/40[89]0/.test(l.gpuModel) ? 3 : /40[67]0|30[78]0|RX ?6[78]00S/.test(l.gpuModel) ? 2 : /4050|30[56]0/.test(l.gpuModel) ? 1 : 0);
export const short = (l: LaptopT) => l.title.replace(/ \(\d{4}\)$/, "");

const GAMES = { kids: "Roblox, Minecraft and Fortnite", light: "Valorant, CS2 and Fortnite", mid: "GTA V, Warzone and Apex", heavy: "the big new games" } as const;
const SIZE = { small: [0, 14.5], standard: [15, 15.9], big: [16, 99] } as const;
const RANK = { new: 0, "like-new": 1, used: 2 } as const;

// P3 "Why it fits you": up to three checks tied to the shopper's answers, plus one honest note (a trade-off, never "bad").
export function fits(l: LaptopT, b: Brief, other?: LaptopT) {
  const kg = kgOf(l),
    inch = inchOf(l),
    hz = hzOf(l),
    tier = tierOf(l),
    size = l.screenSize.replace(/"/g, "");
  const c: string[] = [],
    note: string[] = [], // about what they asked for: shown first
    soft: string[] = []; // general trade-offs, when nothing they asked for is missing
  const need = (ok: boolean, yes: string, no: string) => (ok ? c : note).push(ok ? yes : no);

  // 1. What it's for, as deep as they told us.
  const games = b.games ?? (b.use === "game" || b.also ? "light" : undefined);
  // Roblox and Minecraft run without a gaming graphics card: no "missing" note, a card is a plus.
  if (games === "kids") (tier >= 1 ? c : soft).push(tier >= 1 ? `${l.gpuModel} for ${GAMES.kids}` : "Roblox and Minecraft run on it; a graphics card plays them smoother");
  else if (games) need(tier >= (games === "heavy" ? 2 : 1), `${l.gpuModel} for ${GAMES[games]}`, games === "heavy" ? "The biggest new games run better on a stronger graphics card" : "No gaming graphics card");
  if (b.field === "code") c.push(`${l.processorModel} and ${l.ram} RAM for coding`);
  else if (b.field === "code-heavy") need(gbOf(l.ram) >= 32, `${l.ram} RAM for Docker and virtual machines`, `${l.ram} RAM is the minimum for heavy dev tools`);
  else if (b.field === "office") c.push(b.who === "child" || b.who === "teen" ? "Plenty for homework, online lessons and YouTube" : "Plenty for Excel, documents and calls");
  else if (b.field === "design" || b.field === "photo") c.push(`${l.ram} RAM and ${l.storageCapacity} for your ${b.field === "photo" ? "photos" : "designs"}`);
  else if (b.field === "video" || b.field === "stream") need(tier >= 1, `${l.gpuModel} for editing, ${l.storageCapacity} for footage`, "Video editing runs better with a graphics card");
  else if (b.field === "video-heavy" || b.field === "3d") need(tier >= 2, `${l.gpuModel} for ${b.field === "3d" ? "3D and CAD" : "big video projects"}`, "Big 3D and video work runs better on a stronger graphics card");
  else if (b.field === "music") c.push(`${l.processorModel} and ${l.ram} RAM for your sessions`);
  else if (!games) {
    if (b.use === "media") c.push(`${l.gpuModel} graphics for editing`);
    else if (b.use === "work") c.push(`${l.processorModel} and ${l.ram} RAM`);
    else if (b.use !== "school") c.push(`${l.gpuModel}, ${l.ram} RAM`);
  }

  // What matters most to them, when the use doesn't decide it. "price" is the model's pick (the cheapest that fits).
  if (b.priority === "years") need(gbOf(l.ram) >= 16 && l.year >= 2022, `${l.ram} RAM, from ${l.year}: room to grow`, `From ${l.year}, with ${l.ram} RAM: a newer one lasts longer`);
  else if (b.priority === "fast") need(gbOf(l.ram) >= 16, `${l.processorModel} and ${l.ram} RAM for many apps at once`, `${l.ram} RAM slows down with many apps open`);

  // 2. Money.
  if (b.budget) need(l.price <= b.budget, `${money(l.price)} is inside your ${money(b.budget)}`, `${money(l.price - b.budget)} over your ${money(b.budget)}`);

  // 3. How they'll live with it: carry, size, screen, condition.
  if (b.carry === "daily" || (b.use === "school" && !b.carry)) need(!!kg && kg <= 1.8, `${kg} kg, easy in a backpack`, `${kg} kg is a lot to carry every day`);
  else if (b.carry === "desk" && inch >= 15.6) c.push(`A ${size}-inch screen for your desk`);
  else if (kg && kg <= 1.9) c.push(`Light for a ${size}-inch at ${kg} kg`);
  else if (kg >= 2.4) soft.push(`Heavier at ${kg} kg, a desk-first laptop`);
  if (b.size) {
    const [lo, hi] = SIZE[b.size];
    need(inch >= lo && inch <= hi, `${size}-inch, ${b.size === "small" ? "compact" : b.size === "big" ? "a big screen" : "the usual size"}`, `${size}-inch, not the ${b.size} size you asked for`);
  }
  if (b.refresh) need(hz >= (b.refresh === "fast" ? 240 : 144), `${l.refreshRate} screen, smooth for fast games`, `${l.refreshRate} screen, smooth but not the fastest`);
  if (b.picture) {
    const panel = b.picture === "rich" ? l.title.match(/OLED|Mini-LED/)?.[0] : l.title.match(/2K|QHD/)?.[0];
    need(!!panel, `${panel} screen`, "The listing doesn't name a special screen");
  }
  if (b.condition) need(RANK[l.condition as keyof typeof RANK] <= RANK[b.condition], l.condition === "new" ? "New" : `${l.condition === "used" ? "Used" : "Like new"} and tested, the results are on the listing`, `${l.condition === "used" ? "Used" : "Like new"}, not new`);
  if (gbOf(l.storageCapacity) <= 512 && (games || b.use === "media" || b.field?.startsWith("video"))) soft.push(`${l.storageCapacity} fills up after a few big ${games ? "games" : "projects"}`);
  if (other && l.price > other.price) soft.push(`${money(l.price - other.price)} more than the ${short(other)}`);
  return { checks: c.slice(0, 3), note: [...note, ...soft][0] };
}
