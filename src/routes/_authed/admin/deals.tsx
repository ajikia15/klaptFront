import { useState } from "react";
import { Link, createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { Laptop } from "lucide-react";
import { actOnDeal, listDeals, type Deal, type Pile } from "@/server/deals";

// Admin, phone first: the eBay deals the home-server scanner (ebaywatch) found, in three piles.
// Every button writes to ebay_deal_actions, which takes the deal off its pile and goes back to the scanner.
export const Route = createFileRoute("/_authed/admin/deals")({
  loader: () => listDeals(),
  component: Deals,
});

const PILES: { key: Pile; label: string; done: string; action: "sent" | "asked" | "bought" }[] = [
  { key: "offer", label: "Send an offer", done: "Sent offer", action: "sent" },
  { key: "ask", label: "Ask first", done: "Asked", action: "asked" },
  { key: "over", label: "Over cap", done: "Bought", action: "bought" },
];
const REASONS = ["price", "condition", "model", "seller"] as const;
type Reason = (typeof REASONS)[number];

const usd = (n: number) => "$" + Math.round(n).toLocaleString("en-US");
const ago = (sec: number) => {
  const m = Math.max(0, Math.round((Date.now() / 1000 - sec) / 60));
  return m < 60 ? `${m} min ago` : m < 48 * 60 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
};
const listed = (iso: string) => {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return iso ? `listed ${iso}` : "";
  const d = Math.floor((Date.now() - t) / 86_400_000);
  return d < 1 ? "listed today" : d === 1 ? "listed 1 day ago" : `listed ${d} days ago`;
};

function Deals() {
  const { deals, checked } = Route.useLoaderData();
  const router = useRouter();
  const navigate = useNavigate();
  const [pile, setPile] = useState<Pile>("offer");
  const [gone, setGone] = useState<string[]>([]); // decided here, before the reload confirms it
  const live = deals.filter((d) => !gone.includes(d.item_id));

  async function act(d: Deal, action: "sent" | "asked" | "bought" | "pass", reason?: Reason, note?: string) {
    setGone((g) => [...g, d.item_id]);
    try {
      await actOnDeal({ data: { item_id: d.item_id, action, reason, note } });
    } catch (e) {
      setGone((g) => g.filter((id) => id !== d.item_id));
      alert("Couldn't save that: " + String(e));
      return;
    }
    if (action === "bought")
      return navigate({ to: "/admin/add-listing", search: { title: d.name, gpuModel: d.gpu, shortDesc: d.specs } });
    router.invalidate();
  }

  const shown = live.filter((d) => d.pile === pile);
  return (
    <div className="min-h-screen bg-canvas font-kd text-ink">
      <div className="mx-auto max-w-xl px-4 py-6">
        <div className="mb-4 flex items-baseline justify-between gap-3">
          <h1 className="font-display text-2xl font-bold">Deals</h1>
          <span className="text-sm text-mute">{checked ? `checked ${ago(checked)}` : "not checked yet"}</span>
        </div>

        <div role="tablist" aria-label="Piles" className="mb-4 flex gap-1.5 overflow-x-auto">
          {PILES.map((p) => (
            <button
              key={p.key}
              type="button"
              role="tab"
              aria-selected={pile === p.key}
              onClick={() => setPile(p.key)}
              className={`h-9 shrink-0 rounded-full border px-3 text-sm font-semibold ${
                pile === p.key ? "border-ink/25 bg-ink/[.06] text-ink" : "border-line text-mute"
              }`}
            >
              {p.label} <span className="tabular-nums">{live.filter((d) => d.pile === p.key).length}</span>
            </button>
          ))}
        </div>

        {!deals.length ? (
          <p className="rounded-2xl bg-white p-5 text-mute">
            No deals right now. The scanner on the home server fills this every few minutes with the listings that fit your caps.
          </p>
        ) : !shown.length ? (
          <p className="rounded-2xl bg-white p-5 text-mute">Nothing left in this pile.</p>
        ) : (
          <div className="flex flex-col gap-3">
            {shown.map((d) => (
              <DealCard key={d.item_id} d={d} act={act} />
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

function DealCard({ d, act }: { d: Deal; act: (d: Deal, a: "sent" | "asked" | "bought" | "pass", r?: Reason, note?: string) => void }) {
  const [passing, setPassing] = useState(false);
  const [reason, setReason] = useState<Reason>();
  const [note, setNote] = useState("");
  const pile = PILES.find((p) => p.key === d.pile)!;
  const label = d.kind === "AUCTION" ? "Bid" : d.send < d.ask ? "Offer" : "Buy";
  const gap = Math.round(d.cap - d.total);
  const under = d.discount > 0 ? ` · ${Math.round(d.discount * 100)}% under similar` : "";
  const fits = d.total <= d.cap;
  const btn = "min-h-11 rounded-xl border px-2 text-sm font-bold";
  const plain = btn + " border-line bg-white";

  return (
    <article className="flex flex-col gap-2.5 rounded-2xl bg-white p-3">
      <div className="grid grid-cols-[84px_minmax(0,1fr)] items-start gap-3">
        <div className="grid h-[84px] w-[84px] place-items-center overflow-hidden rounded-xl bg-chip">
          {d.image_url ? (
            <img src={d.image_url} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
          ) : (
            <Laptop size={36} className="text-mute" />
          )}
        </div>
        <div className="min-w-0">
          <div className="leading-tight font-bold">{d.name}</div>
          <div className="mt-0.5 text-sm text-mute">{[d.specs, listed(d.listed_at)].filter(Boolean).join(" · ")}</div>
          <b className="mt-1.5 block text-xl font-extrabold tabular-nums">{usd(d.ask)}</b>
          {label !== "Buy" && (
            <div className="text-sm font-semibold tabular-nums">
              {label} {usd(d.send)}
            </div>
          )}
          {fits ? (
            <div className="text-sm font-bold text-ok">
              {usd(d.total)} shipped · {gap >= 1 ? `${usd(gap)} under your ${usd(d.cap)} cap` : `fits your ${usd(d.cap)} cap`}
              {under}
            </div>
          ) : (
            <div className="text-sm font-bold text-amber-700">
              {usd(-gap)} over your {usd(d.cap)} cap{under}
            </div>
          )}
        </div>
      </div>

      {d.admits && <p className="rounded-lg bg-canvas px-2.5 py-2 text-sm leading-snug">{d.admits}</p>}
      {d.flags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {d.flags.map((f) => (
            <span key={f} className="rounded-full border border-line px-2.5 py-0.5 text-xs text-mute">
              {f}
            </span>
          ))}
        </div>
      )}

      {passing ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            act(d, "pass", reason, note.trim() || undefined);
          }}
          className="flex flex-col gap-2"
        >
          <div className="text-sm text-mute">Why pass?</div>
          <div className="grid grid-cols-2 gap-2 min-[420px]:grid-cols-4">
            {REASONS.map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={reason === r}
                onClick={() => setReason(reason === r ? undefined : r)}
                className={btn + " capitalize " + (reason === r ? "border-ink bg-ink text-white" : "border-line bg-white")}
              >
                {r}
              </button>
            ))}
          </div>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={1000}
            rows={2}
            placeholder="Why? (optional)"
            aria-label="Why? (optional)"
            className="w-full resize-y rounded-xl border border-line px-3 py-2 text-base"
          />
          <button
            type="submit"
            disabled={!reason && !note.trim()}
            className={btn + " border-acc bg-acc text-white disabled:border-line disabled:bg-white disabled:text-mute"}
          >
            Save
          </button>
        </form>
      ) : (
        <div className="grid grid-cols-[1.3fr_1fr_1fr] gap-2">
          <a href={d.url} target="_blank" rel="noreferrer" className={btn + " grid place-items-center border-acc bg-acc text-white"}>
            Open in eBay
          </a>
          <button type="button" onClick={() => act(d, pile.action)} className={plain}>
            {pile.done}
          </button>
          <button type="button" onClick={() => setPassing(true)} className={plain}>
            Pass
          </button>
        </div>
      )}
    </article>
  );
}
