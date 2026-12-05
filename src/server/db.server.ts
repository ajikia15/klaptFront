// ponytail: libsql, always Turso (dev and production share the one database; no ORM).
// DB_PATH=":memory:" is only for the *.check.ts self-checks.
import { createClient, type InValue } from "@libsql/client";
import type { LaptopT } from "@/interfaces/laptopT";
import type { User } from "@/interfaces/userT";

const url = process.env.DB_PATH ? "file:" + process.env.DB_PATH : process.env.TURSO_DATABASE_URL;
if (!url) throw new Error("TURSO_DATABASE_URL is not set (see .env.example)");
export const db = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });

// Every query awaits the schema, which runs once per process.
const ready = db.executeMultiple(`
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS "user" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "username" varchar NOT NULL UNIQUE, "email" varchar NOT NULL, "admin" boolean NOT NULL DEFAULT (0), "password" varchar NOT NULL, "googleId" varchar);
CREATE TABLE IF NOT EXISTS "laptop" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "status" varchar NOT NULL DEFAULT ('pending'), "title" varchar NOT NULL, "price" integer NOT NULL, "shortDesc" varchar NOT NULL, "brand" varchar NOT NULL, "model" varchar NOT NULL, "graphicsType" varchar NOT NULL, "gpuBrand" varchar NOT NULL, "gpuModel" varchar NOT NULL, "vram" varchar NOT NULL, "backlightType" varchar NOT NULL, "processorBrand" varchar NOT NULL, "processorModel" varchar NOT NULL, "cores" integer NOT NULL, "threads" integer NOT NULL, "ram" varchar NOT NULL, "ramType" varchar NOT NULL, "storageType" varchar NOT NULL, "storageCapacity" varchar NOT NULL, "screenSize" varchar NOT NULL, "screenResolution" varchar NOT NULL, "refreshRate" varchar NOT NULL, "weight" varchar NOT NULL, "year" integer NOT NULL, "condition" varchar NOT NULL, "tag" text NOT NULL, "description" text, "images" text NOT NULL, "stockStatus" varchar NOT NULL DEFAULT ('in stock'), "userId" integer REFERENCES "user" ("id"), "isCertified" boolean NOT NULL DEFAULT (0), "testResults" text NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS "favorite" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "userId" integer NOT NULL, "laptopId" integer NOT NULL, UNIQUE ("userId", "laptopId"));
-- AI chat log, anonymous, kept 30 days (server/chat/log.server.ts). messages: JSON [{role, content}]; meta: one entry per answer.
CREATE TABLE IF NOT EXISTS "chat" ("id" text PRIMARY KEY NOT NULL, "createdAt" text NOT NULL, "updatedAt" text NOT NULL, "page" text NOT NULL DEFAULT '', "messages" text NOT NULL, "meta" text NOT NULL DEFAULT '[]');
CREATE INDEX IF NOT EXISTS "chat_updatedAt" ON "chat" ("updatedAt");
-- Thumbs on an answer: chat id, index of the answer in its messages, up or down. One vote per answer, the last one wins.
-- Voice sessions (routes/api/voice.log.ts): one row per flush, ev = JSON [Ev] (kd/voice/speech.ts). Kept 30 days.
CREATE TABLE IF NOT EXISTS "voice_log" ("sid" text NOT NULL, "at" text NOT NULL, "cid" text, "did" text, "ev" text NOT NULL);
CREATE INDEX IF NOT EXISTS "voice_log_sid" ON "voice_log" ("sid");
CREATE INDEX IF NOT EXISTS "voice_log_at" ON "voice_log" ("at");
CREATE TABLE IF NOT EXISTS "chat_feedback" ("chatId" text NOT NULL, "n" integer NOT NULL, "up" boolean NOT NULL, "at" text NOT NULL, PRIMARY KEY ("chatId", "n"));
-- eBay deals (admin /admin/deals). The ebaywatch scanner on the home server writes ebay_deals each cycle and reads
-- ebay_deal_actions back; either side may create them first, so the schema must stay identical in both.
-- Times are Unix seconds. flags: JSON array of strings. discount: fraction under similar listings (0.48).
CREATE TABLE IF NOT EXISTS ebay_deals (item_id TEXT PRIMARY KEY, pile TEXT, name TEXT, specs TEXT, gpu TEXT, kind TEXT, best_offer INTEGER, ask REAL, send REAL, total REAL, cap REAL, median REAL, discount REAL, admits TEXT, flags TEXT, seller TEXT, listed_at TEXT, url TEXT, image_url TEXT, updated_at INTEGER, expires_at INTEGER);
CREATE TABLE IF NOT EXISTS ebay_deal_actions (id INTEGER PRIMARY KEY AUTOINCREMENT, item_id TEXT, action TEXT, reason TEXT, source TEXT, at INTEGER, note TEXT);
CREATE INDEX IF NOT EXISTS ebay_deal_actions_item ON ebay_deal_actions (item_id);
-- Competitor prices (admin /admin/prices). scripts/competitor-prices.mjs saves the closest laptop at a Georgian shop per listing;
-- approving one copies shop and price onto the listing. Keep identical to SCHEMA in that script (either may create it).
-- status: pending | approved | rejected | replaced. specs: JSON {cpu, gpu, ram, storage, screen, resolution, refresh, panel}.
CREATE TABLE IF NOT EXISTS competitor_offers (id INTEGER PRIMARY KEY AUTOINCREMENT, laptop_id INTEGER NOT NULL, shop TEXT NOT NULL, product_id TEXT NOT NULL, name TEXT NOT NULL, specs TEXT NOT NULL DEFAULT '{}', price INTEGER NOT NULL, url TEXT NOT NULL, distance REAL, status TEXT NOT NULL DEFAULT 'pending', checked_at TEXT NOT NULL, decided_at TEXT, UNIQUE (laptop_id, shop, product_id));
`).then(() =>
  // Columns added after the table existed. SQLite has no ADD COLUMN IF NOT EXISTS, so a duplicate is fine.
  Promise.all(
    [
      `"laptop" ADD COLUMN "testResults" text NOT NULL DEFAULT ''`,
      `"laptop" ADD COLUMN "competitorPrice" integer`, // what another Georgian shop charges; null = unknown
      `"laptop" ADD COLUMN "competitorShop" text NOT NULL DEFAULT ''`,
      `"laptop" ADD COLUMN "onlyInGeorgia" boolean NOT NULL DEFAULT 0`,
      `ebay_deal_actions ADD COLUMN note TEXT`, // admin's written reason for a pass; the scanner reads it too
    ].map((col) =>
      db.execute(`ALTER TABLE ${col}`).catch((e) => {
        if (!/duplicate column/i.test(String(e))) throw e;
      }),
    ),
  ),
);

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- rows are untyped SQL results
type Row = Record<string, any>;
export type Param = InValue;
export const all = async (sql: string, ...args: Param[]) => (await ready, (await db.execute({ sql, args })).rows as unknown as Row[]);
export const one = async (sql: string, ...args: Param[]) => (await all(sql, ...args))[0] as Row | undefined;
export const run = async (sql: string, ...args: Param[]) => (await ready, await db.execute({ sql, args }));
export const batch = async (stmts: { sql: string; args: Param[] }[]) => (await ready, await db.batch(stmts, "write"));

const split = (s: string | null) => (s ? s.split(",").filter(Boolean) : []);

// DB row -> LaptopT. tag/images were TypeORM simple-array (comma joined), description simple-json.
export function toLaptop(r: Row): LaptopT {
  return {
    ...r,
    tag: split(r.tag),
    images: split(r.images),
    description: r.description ? JSON.parse(r.description) : {},
    isCertified: !!r.isCertified,
    onlyInGeorgia: !!r.onlyInGeorgia,
  } as LaptopT;
}

// LaptopT (partial) -> DB column values.
export function fromLaptop(l: Partial<LaptopT>): Row {
  const out: Row = { ...l };
  if (l.tag) out.tag = l.tag.join(",");
  if (l.images) out.images = l.images.join(",");
  if (l.description) out.description = JSON.stringify(l.description);
  if (l.isCertified !== undefined) out.isCertified = l.isCertified ? 1 : 0;
  if (l.onlyInGeorgia !== undefined) out.onlyInGeorgia = l.onlyInGeorgia ? 1 : 0;
  delete out.id;
  return out;
}

// ponytail: admin = email listed in ADMIN_EMAILS (comma-separated, case-insensitive).
// The old `admin` column is ignored. Never returns the password hash.
export const isAdminEmail = (email: string, list = process.env.ADMIN_EMAILS ?? "") =>
  !!email && list.split(",").some((e) => e.trim().toLowerCase() === email.toLowerCase());

export function toUser(r: Row): User {
  return { id: r.id, email: r.email, username: r.username, admin: isAdminEmail(r.email) };
}
