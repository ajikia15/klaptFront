// Competitor offers (table competitor_offers, filled by scripts/competitor-prices.mjs) for /admin/prices.
// Approving is the only path that writes competitorShop/competitorPrice onto a listing.
import { all, batch, one } from "./db.server.ts";

export type Status = "pending" | "approved" | "rejected" | "replaced";
export type Specs = { cpu: string; gpu: string; ram: string; storage: string; screen: string; resolution: string; refresh: string; panel: string };
export type Offer = {
  id: number;
  status: Status;
  shop: string;
  name: string;
  price: number;
  url: string;
  distance: number | null;
  checkedAt: string;
  specs: Specs;
  laptop: {
    id: number;
    title: string;
    price: number;
    image: string;
    condition: string;
    year: number;
    specs: Specs;
    shownShop: string; // what the listing shows right now
    shownPrice: number | null;
  };
};

const specs = (s: unknown): Specs => {
  let v: Partial<Specs> = {};
  try {
    v = JSON.parse(String(s ?? "{}"));
  } catch {
    /* keep empty */
  }
  const str = (x: unknown) => String(x ?? "");
  return { cpu: str(v.cpu), gpu: str(v.gpu), ram: str(v.ram), storage: str(v.storage), screen: str(v.screen), resolution: str(v.resolution), refresh: str(v.refresh), panel: str(v.panel) };
};

export async function listOffers(): Promise<Offer[]> {
  const rows = await all(
    `SELECT o.*, l.title, l.price AS our_price, l.images, l.condition, l.year, l.processorModel, l.gpuModel, l.ram, l.storageCapacity,
            l.screenSize, l.screenResolution, l.refreshRate, l.competitorShop, l.competitorPrice
     FROM competitor_offers o JOIN laptop l ON l.id = o.laptop_id
     ORDER BY o.distance IS NULL, o.distance, o.id DESC`, // closest first
  );
  return rows.map((r) => ({
    id: Number(r.id),
    status: r.status as Status,
    shop: String(r.shop),
    name: String(r.name),
    price: Number(r.price),
    url: String(r.url),
    distance: r.distance == null ? null : Number(r.distance),
    checkedAt: String(r.checked_at),
    specs: specs(r.specs),
    laptop: {
      id: Number(r.laptop_id),
      title: String(r.title),
      price: Number(r.our_price),
      image: String(r.images ?? "").split(",")[0] ?? "",
      condition: String(r.condition),
      year: Number(r.year),
      specs: {
        cpu: String(r.processorModel), gpu: String(r.gpuModel), ram: String(r.ram), storage: String(r.storageCapacity),
        screen: String(r.screenSize), resolution: String(r.screenResolution), refresh: String(r.refreshRate), panel: "",
      },
      shownShop: String(r.competitorShop ?? ""),
      shownPrice: r.competitorPrice == null ? null : Number(r.competitorPrice),
    },
  }));
}

// approve: this offer goes on the listing, replacing any earlier approved one.
// reject: off the queue; if it was the one on the listing, the listing stops showing it.
export async function decideOffer(id: number, action: "approve" | "reject") {
  const o = await one(`SELECT * FROM competitor_offers WHERE id = ?`, id);
  if (!o) throw new Error("No such offer");
  const now = new Date().toISOString();
  if (action === "approve")
    await batch([
      { sql: `UPDATE competitor_offers SET status = 'replaced', decided_at = ? WHERE laptop_id = ? AND status = 'approved' AND id <> ?`, args: [now, o.laptop_id, id] },
      { sql: `UPDATE competitor_offers SET status = 'approved', decided_at = ? WHERE id = ?`, args: [now, id] },
      { sql: `UPDATE laptop SET competitorShop = ?, competitorPrice = ? WHERE id = ?`, args: [o.shop, o.price, o.laptop_id] },
    ]);
  else
    await batch([
      { sql: `UPDATE competitor_offers SET status = 'rejected', decided_at = ? WHERE id = ?`, args: [now, id] },
      ...(o.status === "approved"
        ? [{ sql: `UPDATE laptop SET competitorShop = '', competitorPrice = NULL WHERE id = ? AND competitorShop = ?`, args: [o.laptop_id, o.shop] }]
        : []),
    ]);
}
