import { useEffect, useRef, useState } from "react";
import { fits, gbOf, kgOf, short, tierOf, type Brief, type Use } from "./brief";
export { tierOf, type Brief, type Use };
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Check, Equal, Gamepad2, Gauge, Info, Laptop, Minus, Rocket } from "lucide-react";
import type { LaptopT } from "@/interfaces/laptopT";
import { Icon, Meta, Tile, money, specLine } from "./ui";
import { laptopQ } from "./data";

// The guided picking cards of Kaido AI (design rounds 2026-11-28, board Ls6mGVBeiVwa6vRTtF293i): what-for tiles
// (3dicons pictures, the site's picture language), the B12 budget, the P3 "Why it fits you" card, the C3 compare.
// Rule: never show the shopper our stock (no counts, no "N match").

export const useLaptop = (id: number) => useQuery({ ...laptopQ(id), enabled: id > 0 }).data as LaptopT | undefined;

// Each use: its tile (same colour and glyph as the home page), a hint of what matters for a beginner, and, for voice
// mode, a laptop photo of that kind (an example of the kind, not a pick: owner 2026-12-01).
export const USES: { k: Use; label: string; c: string; icon: string; hint: string; img?: string; say: string }[] = [
  { k: "game", label: "Gaming", c: "t-red", icon: "sports_esports", hint: "Graphics matter most", img: "/laptops/legion-5.webp", say: "Games first, so graphics matter most." },
  { k: "school", label: "School and uni", c: "t-blue", icon: "school", hint: "Weight and price matter", img: "/laptops/thinkpad-x380-yoga.webp", say: "Coursework and notes, so weight and price matter." },
  { k: "work", label: "Work and coding", c: "t-graphite", icon: "work", hint: "Processor and memory matter", img: "/laptops/thinkpad-e15.webp", say: "Work and code, so the processor and memory matter." },
  { k: "media", label: "Photo and video", c: "t-pink", icon: "brush", hint: "Graphics and a good screen", img: "/laptops/zephyrus-g14.webp", say: "Editing leans on graphics and a good screen." },
  // Not the money first: what it will do, in everyday words (the week card, owner 2026-12-01).
  { k: "any", label: "Help me decide", c: "t-orange", icon: "help", hint: "A few easy questions instead", say: "No problem. What will it do in a normal week? Pick up to three. [ask:week]" },
];

// Chat shows the uses as a list with hints (read at leisure); voice mode as photos (taken in at a glance while the
// assistant talks). Spec: https://claude.ai/artifact/AZPFJpcPmZf37L2K1vGYbr
export function UseTiles({ onPick, look = "list" }: { onPick: (u: (typeof USES)[number]) => void; look?: "list" | "photos" }) {
  if (look === "photos")
    return (
      <div className="grid grid-cols-2 gap-2 pl-2">
        {USES.map((u) =>
          u.img ? (
            <button key={u.k} type="button" onClick={() => onPick(u)} className="grid gap-2 rounded-[22px] bg-white p-1.5 pb-3 text-left">
              <span className="grid h-[92px] place-items-center rounded-[17px] bg-chip">
                <img src={u.img} alt="" className="max-h-[72px] max-w-[84%] object-contain" />
              </span>
              <b className="px-1.5 text-[15px] font-semibold tracking-tight">{u.label}</b>
            </button>
          ) : (
            <button key={u.k} type="button" onClick={() => onPick(u)} className="col-span-2 flex items-center gap-3 rounded-[calc(32px*0.26+8px)] bg-white p-2 pr-4 text-left">
              <Tile c={u.c} icon={u.icon} size={32} className="flat" />
              <b className="text-[15px] font-semibold tracking-tight">{u.label}</b>
            </button>
          ),
        )}
      </div>
    );
  return (
    <div className="kd-list ml-2">
      {USES.map((u) => (
        <button key={u.k} type="button" onClick={() => onPick(u)} className="kd-row">
          <Tile c={u.c} icon={u.icon} size={32} className="flat" />
          <span className="grid min-w-0 flex-1">
            <b className="text-[15px] font-semibold tracking-tight">{u.label}</b>
            <span className="text-[13px] text-mute">{u.hint}</span>
          </span>
          <Icon name="chevron_right" className="text-[20px] text-mute" />
        </button>
      ))}
    </div>
  );
}

// B12: one "Up to" handle on three equal segments lined up over the Entry / Mid / High end pills. Price is linear
// inside each segment, so the segment edges match the pills.
const MIN = 1000,
  MAX = 4000,
  STEP = 50;
const STOPS = [
  { n: "Entry", Icon: Gamepad2, lo: 1000, hi: 2000, game: "Good for lighter and older games", other: "Everyday tasks and light apps" },
  { n: "Mid", Icon: Gauge, lo: 2000, hi: 3000, game: "Modern games at high settings", other: "Smooth multitasking and heavier apps" },
  { n: "High end", Icon: Rocket, lo: 3000, hi: 4000, game: "Top graphics and screens", other: "Top performance and screens" },
];
const stopOf = (v: number) => Math.max(0, STOPS.findIndex((s) => v <= s.hi));
const clamp = (v: number) => Math.round(Math.min(MAX, Math.max(MIN, v)) / STEP) * STEP;

export function BudgetCard({ gaming, onDone }: { gaming: boolean; onDone: (v: number) => void }) {
  const [v, setV] = useState(2000);
  const track = useRef<HTMLDivElement>(null);
  const segs = useRef<(HTMLDivElement | null)[]>([]);
  const [x, setX] = useState<number | null>(null);
  const i = stopOf(v),
    s = STOPS[i];

  // The handle's left edge, measured from the segment it sits in (so it follows the real layout).
  useEffect(() => {
    const place = () => {
      const r = segs.current[i]?.getBoundingClientRect(),
        t = track.current?.getBoundingClientRect();
      if (r && t) setX(r.left - t.left + ((v - s.lo) / (s.hi - s.lo)) * r.width);
    };
    place();
    addEventListener("resize", place);
    return () => removeEventListener("resize", place);
  }, [v, i, s]);

  const at = (cx: number) => {
    const rs = segs.current.map((e) => e!.getBoundingClientRect());
    const j = rs.findIndex((r) => cx <= r.right);
    if (j < 0) return MAX;
    if (cx < rs[j].left) return j ? STOPS[j - 1].hi : MIN; // in a gap: the end of the segment before it
    return STOPS[j].lo + ((cx - rs[j].left) / rs[j].width) * (STOPS[j].hi - STOPS[j].lo);
  };
  const drag = useRef(false);
  const keys: Record<string, number> = { ArrowRight: STEP, ArrowUp: STEP, ArrowLeft: -STEP, ArrowDown: -STEP, PageUp: 500, PageDown: -500 };

  return (
    <div className="ml-2 grid gap-4 rounded-[30px] bg-white px-[18px] pt-5 pb-[18px]">
      <div>
        <div className="text-[13px] text-mute">Up to</div>
        <div className="text-[34px] leading-tight font-semibold tracking-[-0.04em] tabular-nums">{money(v)}</div>
      </div>
      <div>
        <div
          ref={track}
          className="relative grid cursor-pointer touch-none grid-cols-3 gap-2 py-3.5"
          onPointerDown={(e) => setV(clamp(at(e.clientX)))}
        >
          {STOPS.map((t, j) => (
            <div
              key={t.n}
              ref={(e) => {
                segs.current[j] = e;
              }}
              className="h-2 rounded-full"
              style={{ background: j < i ? "#111" : j > i ? "#e3e3e6" : `linear-gradient(90deg,#111 ${((v - t.lo) / (t.hi - t.lo)) * 100}%,#e3e3e6 0)` }}
            />
          ))}
          <div
            role="slider"
            tabIndex={0}
            aria-label="Maximum budget"
            aria-valuemin={MIN}
            aria-valuemax={MAX}
            aria-valuenow={v}
            aria-valuetext={`Up to ${money(v)}`}
            className="absolute top-1/2 -mt-[15px] -ml-[15px] size-[30px] cursor-grab touch-none rounded-full bg-white shadow-[0_0_0_1.5px_#111,0_2px_6px_rgba(0,0,0,.18)] outline-offset-2 focus-visible:outline-2"
            style={{ left: x ?? `${((v - MIN) / (MAX - MIN)) * 100}%` }}
            onPointerDown={(e) => {
              e.stopPropagation();
              drag.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => drag.current && setV(clamp(at(e.clientX)))}
            onPointerUp={() => (drag.current = false)}
            onKeyDown={(e) => {
              const k = keys[e.key] ?? (e.key === "Home" ? MIN - v : e.key === "End" ? MAX - v : 0);
              if (k) {
                e.preventDefault();
                setV(clamp(v + k));
              }
            }}
          />
        </div>
        <div className="-mt-1.5 flex justify-between text-xs text-mute tabular-nums">
          <span>{money(MIN)}</span>
          <span>{money(MAX)}</span>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {STOPS.map((t, j) => (
          <button
            key={t.n}
            type="button"
            onClick={() => setV(t.hi)}
            aria-pressed={j === i}
            className="kd-pill plain h-[38px] justify-center gap-1.5 px-2 text-sm"
          >
            <t.Icon size={16} strokeWidth={1.7} /> {t.n}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2.5 rounded-[18px] bg-chip px-3.5 py-3 text-sm leading-snug">
        <s.Icon size={20} strokeWidth={1.7} className="shrink-0" />
        <span>
          <b className="font-semibold">{s.n}.</b> {gaming ? s.game : s.other}
        </span>
      </div>
      <button type="button" onClick={() => onDone(v)} className="kd-btn lg">
        Show laptops
      </button>
    </div>
  );
}

// What the shopper told the guided questions, read back from the conversation.
// `full`: as wide as its slot (voice mode's card stack) instead of a fixed card in a row.
export function Rec({ id, best, brief, other, onAsk, full = false }: { id: number; best: boolean; brief: Brief; other?: number; onAsk: (l: LaptopT) => void; full?: boolean }) {
  const l = useLaptop(id),
    o = useLaptop(other ?? 0);
  if (!l) return <div className="h-[300px] w-[330px] shrink-0 animate-pulse rounded-[30px] bg-white" />;
  const f = fits(l, brief, o);
  return (
    <div className={`flex shrink-0 flex-col gap-3 rounded-[30px] bg-white p-3.5 ${full ? "w-full" : "w-[min(330px,84vw)]"}`}>
      <div className="flex gap-3">
        <div className="grid h-[112px] w-24 shrink-0 place-items-center rounded-[18px] bg-chip">
          {l.images[0] ? <img src={l.images[0]} alt="" className="w-[84px] object-contain" /> : <Laptop size={34} strokeWidth={1.5} className="text-mute" />}
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="kd-tag self-start">{best ? "Best match" : "Also fits"}</span>
          <div className="mt-1.5 line-clamp-2 font-display text-[17px] leading-tight font-bold tracking-[-0.01em]">{l.title}</div>
          <div className="truncate text-[11.5px] text-mute">{specLine(l)}</div>
          <Meta l={l} />
          <div className="mt-auto font-display text-[17px] font-extrabold tabular-nums text-[#0f8a4f]">{money(l.price)}</div>
        </div>
      </div>
      <div className="rounded-[16px] bg-chip px-3 py-2.5">
        <div className="font-display text-sm font-bold tracking-tight">Why it fits you</div>
        <ul className="mt-2 grid gap-[7px] text-[13.5px] leading-snug">
          {f.checks.map((t) => (
            <li key={t} className="flex gap-2">
              <Check size={16} strokeWidth={2.2} className="mt-px shrink-0 text-ok" />
              {t}
            </li>
          ))}
          {f.note && (
            <li className="flex gap-2 text-[#6b6b70]">
              <Info size={16} strokeWidth={1.9} className="mt-px shrink-0 text-mute" />
              {f.note}
            </li>
          )}
        </ul>
      </div>
      <div className="mt-auto flex items-center gap-2">
        <Link to="/laptop/$laptopId" params={{ laptopId: String(id) }} className="kd-btn-white sm flex-1">
          See details
        </Link>
        <button type="button" onClick={() => onAsk(l)} className="kd-btn sm flex-1">
          Ask about it
        </button>
      </div>
    </div>
  );
}

// C3 "Where each wins": what each laptop does better, ties named once, one verdict line.
const SPECS: { win: (a: LaptopT, b: LaptopT) => number; say: (x: LaptopT, y: LaptopT) => string; same: (x: LaptopT) => string }[] = [
  { win: (a, b) => b.price - a.price, say: (x, y) => `${money(Math.abs(x.price - y.price))} cheaper`, same: () => "price" },
  { win: (a, b) => kgOf(b) - kgOf(a), say: (x, y) => `${Math.abs(kgOf(x) - kgOf(y)).toFixed(2)} kg lighter`, same: () => "weight" },
  // Same tier (an RTX 4050 and a 3050 Ti): the newer generation wins, so two different chips are never called the same.
  { win: (a, b) => tierOf(a) - tierOf(b) || gpuNo(a) - gpuNo(b), say: (x) => `${x.gpuModel} graphics`, same: (x) => `graphics (${x.gpuModel})` },
  { win: (a, b) => gbOf(a.ram) - gbOf(b.ram), say: (x) => `${x.ram} RAM`, same: (x) => `RAM (${x.ram})` },
  { win: (a, b) => gbOf(a.storageCapacity) - gbOf(b.storageCapacity), say: (x) => `${x.storageCapacity} storage`, same: (x) => `storage (${x.storageCapacity})` },
  { win: (a, b) => parseInt(a.refreshRate) - parseInt(b.refreshRate), say: (x) => `${x.refreshRate} screen`, same: (x) => `refresh (${x.refreshRate})` },
];

const gpuNo = (l: LaptopT) => Number(l.gpuModel.match(/\d{4}/)?.[0] ?? 0);
const points = (n: number) => `${n} point${n === 1 ? "" : "s"}`;

export function Compare({ ids }: { ids: [number, number] }) {
  const a = useLaptop(ids[0]),
    b = useLaptop(ids[1]);
  if (!a || !b) return <div className="ml-2 h-[280px] animate-pulse rounded-[30px] bg-white" />;
  const wa: string[] = [],
    wb: string[] = [],
    same: string[] = [];
  for (const s of SPECS) {
    const d = s.win(a, b) || 0;
    if (!d) same.push(s.same(a));
    else if (d > 0) wa.push(s.say(a, b));
    else wb.push(s.say(b, a));
  }
  const [A, B, nA, nB] = wa.length >= wb.length ? [a, b, wa.length, wb.length] : [b, a, wb.length, wa.length];
  const verdict = nB ? `The ${short(A)} wins on ${points(nA)}, the ${short(B)} on ${points(nB)}. Pick by what matters most to you.` : `The ${short(A)} comes out ahead on every point that differs.`;
  const col = (w: string[], x: LaptopT) => (
    <ul className="grid content-start gap-2 rounded-[20px] bg-chip p-3 text-[13px] leading-snug">
      {w.length ? (
        w.map((t) => (
          <li key={t} className="flex gap-1.5">
            <Check size={15} strokeWidth={2.2} className="mt-px shrink-0 text-ok" />
            {t}
          </li>
        ))
      ) : (
        <li className="flex gap-1.5 text-mute">
          <Minus size={15} className="mt-px shrink-0" />
          No edge over the {short(x)}
        </li>
      )}
    </ul>
  );
  const head = (l: LaptopT) => (
    <div>
      <div className="grid h-[92px] place-items-center rounded-[20px] bg-[#f1f1f2]">{l.images[0] ? <img src={l.images[0]} alt="" className="h-[76px] max-w-[84%] object-contain" /> : <Laptop size={30} className="text-mute" />}</div>
      <b className="mt-2 block text-[14.5px] leading-tight font-semibold tracking-tight">{short(l)}</b>
      <span className="text-sm text-[#6b6b70] tabular-nums">{money(l.price)}</span>
    </div>
  );
  return (
    <div className="ml-2 grid gap-3 rounded-[30px] bg-white p-3.5">
      <div className="grid grid-cols-2 gap-2.5">
        {head(a)}
        {head(b)}
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        {col(wa, b)}
        {col(wb, a)}
      </div>
      {same.length > 0 && (
        <div className="flex gap-2 text-[13px] leading-snug text-[#6b6b70]">
          <Equal size={15} className="mt-px shrink-0" />
          Same on both: {same.join(", ")}.
        </div>
      )}
      <p className="text-[14.5px] leading-snug font-medium">{verdict}</p>
    </div>
  );
}
