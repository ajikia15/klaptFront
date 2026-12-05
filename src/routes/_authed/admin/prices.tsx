import { useState } from "react";
import { Link, createFileRoute, useRouter } from "@tanstack/react-router";
import { Laptop } from "lucide-react";
import { decideOffer, listOffers, type Offer, type Specs, type Status } from "@/server/competitors";

// Admin, phone first: the closest laptop at another Georgian shop for each listing, as found by scripts/competitor-prices.mjs.
// Approve copies the shop and price onto the listing (the shop shows it); nothing reaches the shop without that.
export const Route = createFileRoute("/_authed/admin/prices")({
  loader: () => listOffers(),
  component: Prices,
});

const TABS: { key: string; label: string; has: Status[] }[] = [
  { key: "review", label: "To review", has: ["pending"] },
  { key: "live", label: "On the shop", has: ["approved"] },
  { key: "off", label: "Rejected", has: ["rejected", "replaced"] },
];

const gel = (n: number) => n.toLocaleString("en-US") + " ₾";
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

// Sizes in GB (1TB = 1024), GPU by its model number, anything else by its letters and digits.
const size = (s: string) => {
  const m = s.match(/(\d+(?:\.\d+)?)\s*(TB|GB)/i);
  return m ? +m[1] * (/tb/i.test(m[2]) ? 1024 : 1) : null;
};
const key = (s: string) => {
  const gpu = s.match(/(rtx|gtx|rx)\s*(\d{4}\s*(ti)?)/i);
  if (gpu) return gpu[1].toLowerCase() + gpu[2].replace(/\s/g, "").toLowerCase();
  return size(s) ?? s.toLowerCase().replace(/[^a-z0-9.]/g, "");
};
const screen = (s: Specs) => [s.screen.replace(/\s*inches?/i, '"'), s.resolution, s.refresh, s.panel].filter(Boolean).join(" · ");

function Prices() {
  const offers = Route.useLoaderData();
  const router = useRouter();
  const [tab, setTab] = useState("review");
  const [busy, setBusy] = useState<number | null>(null);

  async function decide(o: Offer, action: "approve" | "reject") {
    setBusy(o.id);
    try {
      await decideOffer({ data: { id: o.id, action } });
      await router.invalidate();
    } catch (e) {
      alert("Couldn't save that: " + String(e));
    } finally {
      setBusy(null);
    }
  }

  const current = TABS.find((t) => t.key === tab)!;
  const shown = offers.filter((o) => current.has.includes(o.status));
  return (
    <div className="min-h-screen bg-canvas font-kd text-ink">
      <div className="mx-auto max-w-xl px-4 py-6">
        <h1 className="mb-1 font-display text-2xl font-bold">Competitor prices</h1>
        <p className="mb-4 text-sm text-mute">
          The closest new laptop at Zoommer, Alta, Elit Electronics, Metromart, Kontakt or Megatechnica for each listing, only when we're at least 500 ₾ cheaper. Approve puts the price on the
          listing.
        </p>

        <div role="tablist" aria-label="Status" className="mb-4 flex gap-1.5 overflow-x-auto">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={`h-9 shrink-0 rounded-full border px-3 text-sm font-semibold ${
                tab === t.key ? "border-ink/25 bg-ink/[.06] text-ink" : "border-line text-mute"
              }`}
            >
              {t.label} <span className="tabular-nums">{offers.filter((o) => t.has.includes(o.status)).length}</span>
            </button>
          ))}
        </div>

        {!offers.length ? (
          <p className="rounded-2xl bg-white p-5 text-mute">
            Nothing yet. Run <code>node scripts/competitor-prices.mjs</code> to look up the shops.
          </p>
        ) : !shown.length ? (
          <p className="rounded-2xl bg-white p-5 text-mute">Nothing here.</p>
        ) : (
          <div className="flex flex-col gap-3">
            {shown.map((o) => (
              <OfferCard key={o.id} o={o} busy={busy === o.id} decide={decide} />
            ))}
          </div>
        )}

        <Link to="/admin/listings" className="mt-8 inline-block text-sm text-mute">
          ← Listings
        </Link>
      </div>
    </div>
  );
}

function OfferCard({ o, busy, decide }: { o: Offer; busy: boolean; decide: (o: Offer, a: "approve" | "reject") => void }) {
  const ours = o.laptop;
  const gap = o.price - ours.price;
  const rows: [string, string, string][] = [
    ["CPU", ours.specs.cpu, o.specs.cpu],
    ["Graphics", ours.specs.gpu, o.specs.gpu],
    ["RAM", ours.specs.ram, o.specs.ram],
    ["Storage", ours.specs.storage, o.specs.storage],
    ["Screen", screen(ours.specs), screen(o.specs)],
    ["Condition", `${ours.condition}, ${ours.year}`, "new"],
  ];
  const btn = "min-h-11 rounded-xl border px-2 text-sm font-bold disabled:opacity-50";
  const plain = btn + " border-line bg-white";

  return (
    <article className="flex flex-col gap-3 rounded-2xl bg-white p-3">
      <div className="grid grid-cols-[64px_minmax(0,1fr)] items-start gap-3">
        <div className="grid h-16 w-16 place-items-center overflow-hidden rounded-xl bg-chip">
          {ours.image ? <img src={ours.image} alt="" loading="lazy" className="h-full w-full object-contain" /> : <Laptop size={28} className="text-mute" />}
        </div>
        <div className="min-w-0">
          <Link to="/laptop/$laptopId" params={{ laptopId: String(ours.id) }} className="leading-tight font-bold">
            {ours.title}
          </Link>
          <div className="mt-0.5 text-sm text-mute">
            vs {o.shop}: {o.name}
          </div>
          <div className={`mt-1 text-sm font-bold ${gap >= 500 ? "text-ok" : "text-amber-700"}`}>
            We're {gap >= 0 ? `${gap.toLocaleString("en-US")} ₾ cheaper` : `${(-gap).toLocaleString("en-US")} ₾ dearer`}
            {o.distance != null && <span className="font-normal text-mute"> · distance {o.distance} (0 = same specs, over 3 never shows up)</span>}
          </div>
        </div>
      </div>

      <table className="w-full table-fixed text-sm">
        <thead>
          <tr className="text-left text-mute">
            <th className="w-[22%] pb-1 font-normal" />
            <th className="pb-1 font-semibold text-ink">Kaido</th>
            <th className="pb-1 font-semibold text-ink">{o.shop}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, a, b]) => {
            const differs = key(a) !== key(b);
            return (
              <tr key={label} className={`align-top ${differs ? "bg-amber-50" : ""}`}>
                <td className="py-1 pr-2 pl-1 text-mute">{label}</td>
                <td className="py-1 pr-2 break-words">{a || "—"}</td>
                <td className="py-1 pr-1 break-words">{b || "—"}</td>
              </tr>
            );
          })}
          <tr className="border-t border-line align-top font-bold">
            <td className="py-1.5 pl-1 font-normal text-mute">Price</td>
            <td className="py-1.5 tabular-nums">{gel(ours.price)}</td>
            <td className="py-1.5 tabular-nums">{gel(o.price)}</td>
          </tr>
        </tbody>
      </table>

      <div className="text-xs text-mute">
        Checked {day(o.checkedAt)} on {new URL(o.url).hostname}
        {ours.shownShop && ` · the listing shows ${ours.shownShop} ${ours.shownPrice != null ? gel(ours.shownPrice) : ""}`}
      </div>

      <div className="grid grid-cols-[1.3fr_1fr_1fr] gap-2">
        <a href={o.url} target="_blank" rel="noreferrer" aria-label={`Open on ${o.shop}`} className={plain + " grid place-items-center"}>
          {o.shop} ↗
        </a>
        <button
          type="button"
          disabled={busy || o.status === "approved"}
          onClick={() => decide(o, "approve")}
          className={btn + " border-acc bg-acc text-white"}
        >
          {o.status === "approved" ? "Approved" : "Approve"}
        </button>
        <button type="button" disabled={busy || o.status === "rejected"} onClick={() => decide(o, "reject")} className={plain}>
          {o.status === "approved" ? "Take off" : "Reject"}
        </button>
      </div>
    </article>
  );
}
