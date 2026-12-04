// The admin's eBay deals (routes/_authed/admin/deals.tsx). The ebaywatch scanner on the home server writes
// ebay_deals each cycle and reads ebay_deal_actions back (schema in db.server.ts). Times are Unix seconds.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAdmin } from "./session.server";
import { all, one, run } from "./db.server";

export type Pile = "offer" | "ask" | "over";
export type Deal = {
  item_id: string;
  pile: Pile;
  name: string;
  specs: string;
  gpu: string;
  kind: string;
  best_offer: boolean;
  ask: number;
  send: number;
  total: number;
  cap: number;
  discount: number;
  admits: string;
  flags: string[];
  listed_at: string;
  url: string;
  image_url: string;
};

const flags = (s: unknown): string[] => {
  try {
    const v = JSON.parse(String(s ?? "[]"));
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
};

// Live deals: not expired, and nothing decided on them yet (any action takes a deal off its pile).
export const listDeals = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  const now = Math.floor(Date.now() / 1000);
  const rows = await all(
    `SELECT * FROM ebay_deals d
     WHERE (expires_at IS NULL OR expires_at > ?)
       AND NOT EXISTS (SELECT 1 FROM ebay_deal_actions a WHERE a.item_id = d.item_id)
     ORDER BY discount DESC`,
    now,
  );
  const checked = (await one(`SELECT MAX(updated_at) AS at FROM ebay_deals`))?.at;
  const deals: Deal[] = rows.map((r) => ({
    item_id: String(r.item_id),
    pile: (["offer", "ask", "over"].includes(r.pile) ? r.pile : "over") as Pile,
    name: String(r.name ?? ""),
    specs: String(r.specs ?? ""),
    gpu: String(r.gpu ?? ""),
    kind: String(r.kind ?? ""),
    best_offer: !!r.best_offer,
    ask: Number(r.ask ?? 0),
    send: Number(r.send ?? 0),
    total: Number(r.total ?? 0),
    cap: Number(r.cap ?? 0),
    discount: Number(r.discount ?? 0),
    admits: String(r.admits ?? ""),
    flags: flags(r.flags),
    listed_at: String(r.listed_at ?? ""),
    url: String(r.url ?? ""),
    image_url: String(r.image_url ?? ""),
  }));
  return { deals, checked: checked == null ? null : Number(checked) };
});

export const actOnDeal = createServerFn({ method: "POST" })
  .validator(
    z.object({
      item_id: z.string().min(1).max(40),
      action: z.enum(["sent", "asked", "bought", "pass"]),
      reason: z.enum(["price", "condition", "model", "seller"]).optional(),
      note: z.string().trim().max(1000).optional(), // pass only: the admin's own words, read by the scanner
    }),
  )
  .handler(async ({ data }) => {
    await requireAdmin();
    const note = data.note || null;
    await run(
      `INSERT INTO ebay_deal_actions (item_id, action, reason, source, at, note) VALUES (?, ?, ?, 'kaido', ?, ?)`,
      data.item_id,
      data.action,
      data.reason ?? (note ? "other" : null), // a note with no chip is reason 'other'
      Math.floor(Date.now() / 1000),
      note,
    );
  });
