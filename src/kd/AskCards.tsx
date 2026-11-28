import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Check, Equal, Gamepad2, Gauge, Info, Laptop, MessageCircle, Minus, Rocket, Sparkles } from "lucide-react";
import type { LaptopT } from "@/interfaces/laptopT";
import { Meta, Pill, money, specLine } from "./ui";
import { laptopQ } from "./data";

// The guided picking cards of Kaido AI (design rounds 2026-11-28, board Ls6mGVBeiVwa6vRTtF293i): what-for tiles
// (3dicons pictures, the site's picture language), the B12 budget, the P3 "Why it fits you" card, the C3 compare.
// Rule: never show the shopper our stock (no counts, no "N match").

export const useLaptop = (id: number) => useQuery({ ...laptopQ(id), enabled: id > 0 }).data as LaptopT | undefined;

// Pictures: 3dicons by Vijay Verma, CC0 (https://3dicons.co), colour "dynamic" finish, in public/3d.
export type Use = "game" | "school" | "work" | "media" | "any";
export const USES: { k: Use; label: string; img: string; say: string }[] = [
  { k: "game", label: "Gaming", img: "/3d/gaming.webp", say: "Games first, so graphics matter most." },
  { k: "school", label: "School and uni", img: "/3d/school.webp", say: "Coursework and notes, so weight and price matter." },
  { k: "work", label: "Work and coding", img: "/3d/work.webp", say: "Work and code, so the processor and memory matter." },
  { k: "media", label: "Photo and video", img: "/3d/media.webp", say: "Editing leans on graphics and a good screen." },
  { k: "any", label: "Help me decide", img: "/3d/decide.webp", say: "No problem, let's start with the money." },
];

export function UseTiles({ onPick }: { onPick: (u: (typeof USES)[number]) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2.5 pl-2">
      {USES.map((u) =>
        u.k === "any" ? (
          <button key={u.k} type="button" onClick={() => onPick(u)} className="col-span-2 flex items-center gap-3 rounded-full bg-white py-2.5 pr-5 pl-3 text-left transition active:scale-[.98]">
            <img src={u.img} alt="" className="size-11" />
            <b className="text-[15.5px] font-semibold tracking-tight">{u.label}</b>
          </button>
        ) : (
          <button key={u.k} type="button" onClick={() => onPick(u)} className="rounded-[26px] bg-white p-2 pb-3 text-left transition active:scale-[.97]">
            <img src={u.img} alt="" className="aspect-[3/2] w-full rounded-[19px] bg-gradient-to-b from-[#fdfdfd] to-[#ececee] object-contain py-2.5" />
            <b className="mx-2 mt-2.5 block text-[15.5px] font-semibold tracking-tight">{u.label}</b>
          </button>
        ),
      )}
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
            className={`flex h-[38px] items-center justify-center gap-1.5 rounded-full text-sm font-medium transition ${j === i ? "bg-ink text-white" : "bg-chip"}`}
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
      <button type="button" onClick={() => onDone(v)} className="h-[50px] rounded-full bg-ink text-base font-medium text-white transition active:scale-[.98]">
        Show laptops
      </button>
    </div>
  );
}

// What the shopper told the guided questions, read back from the conversation.
export type Brief = { use?: Use; budget?: number };
const kgOf = (l: LaptopT) => parseFloat(l.weight ?? "") || 0;
const gbOf = (s: string) => (parseFloat(s) || 0) * (/TB/i.test(s) ? 1000 : 1);
export const tierOf = (l: LaptopT) => (/40[89]0/.test(l.gpuModel) ? 3 : /40[67]0|30[78]0/.test(l.gpuModel) ? 2 : /4050|30[56]0/.test(l.gpuModel) ? 1 : 0);
const short = (l: LaptopT) => l.title.replace(/ \(\d{4}\)$/, "");

// P3 "Why it fits you": up to three checks tied to the shopper's answers, plus one honest note. Only listing data.
function fits(l: LaptopT, b: Brief, other?: LaptopT) {
  const kg = kgOf(l),
    size = l.screenSize.replace(/"/g, "");
  const c: string[] = [],
    note: string[] = [];
  if (b.use === "game") c.push(`Gaming: ${l.gpuModel} graphics`);
  else if (b.use === "media") c.push(`${l.gpuModel} graphics for editing`);
  else if (b.use === "work") c.push(`${l.processorModel} and ${l.ram} RAM`);
  else if (b.use === "school" && kg && kg <= 2) c.push(`${kg} kg, easy to carry`);
  else c.push(`${l.gpuModel}, ${l.ram} RAM`);
  if (b.budget) (l.price <= b.budget ? c : note).push(`${money(l.price)} is ${l.price <= b.budget ? "inside" : "above"} your ${money(b.budget)}`);
  if (kg && kg <= 1.9 && !c[0].includes("carry")) c.push(`Light for a ${size}-inch at ${kg} kg`);
  else if (kg >= 2.4) note.push(`Heavier at ${kg} kg, a desk-first laptop`);
  if (gbOf(l.storageCapacity) <= 512 && (b.use === "game" || b.use === "media")) note.push(`${l.storageCapacity} fills up after a few big ${b.use === "game" ? "games" : "projects"}`);
  if (other && l.price > other.price) note.push(`${money(l.price - other.price)} more than the ${short(other)}`);
  return { checks: c.slice(0, 3), note: note[0] };
}

export function Rec({ id, best, brief, other, onAsk }: { id: number; best: boolean; brief: Brief; other?: number; onAsk: (l: LaptopT) => void }) {
  const l = useLaptop(id),
    o = useLaptop(other ?? 0);
  if (!l) return <div className="h-[300px] w-[330px] shrink-0 animate-pulse rounded-[30px] bg-white" />;
  const f = fits(l, brief, o);
  return (
    <div className="flex w-[min(330px,84vw)] shrink-0 flex-col gap-3 rounded-[30px] bg-white p-3.5">
      <div className="flex gap-3">
        <div className="grid h-[112px] w-24 shrink-0 place-items-center rounded-[22px] bg-[#f1f1f2]">
          {l.images[0] ? <img src={l.images[0]} alt="" className="w-[84px] object-contain" /> : <Laptop size={34} strokeWidth={1.5} className="text-mute" />}
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <Pill className="h-6 self-start text-[10.5px]">{best ? <><Sparkles size={11} fill="currentColor" /> Best match</> : "Also fits"}</Pill>
          <div className="mt-1 line-clamp-2 text-[17px] leading-tight font-medium tracking-tight">{l.title}</div>
          <div className="truncate text-[11.5px] text-mute">{specLine(l)}</div>
          <Meta l={l} />
          <div className="mt-auto text-[17px] font-bold tabular-nums">{money(l.price)}</div>
        </div>
      </div>
      <div>
        <div className="text-sm font-semibold tracking-tight">Why it fits you</div>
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
        <Link to="/laptop/$laptopId" params={{ laptopId: String(id) }} className="inline-flex h-[38px] flex-1 items-center justify-center gap-2.5 rounded-full border border-[#cfcfd2] text-[13px] font-medium">
          View product <ArrowRight size={16} />
        </Link>
        <button type="button" onClick={() => onAsk(l)} className="inline-flex h-[38px] items-center gap-1.5 rounded-full px-2.5 text-[12.5px] text-[#6b6b70] hover:text-ink">
          <MessageCircle size={15} /> Ask about this one
        </button>
      </div>
    </div>
  );
}

// C3 "Where each wins": what each laptop does better, ties named once, one verdict line.
const SPECS: { win: (a: LaptopT, b: LaptopT) => number; say: (x: LaptopT, y: LaptopT) => string; same: (x: LaptopT) => string }[] = [
  { win: (a, b) => b.price - a.price, say: (x, y) => `${money(Math.abs(x.price - y.price))} cheaper`, same: () => "price" },
  { win: (a, b) => kgOf(b) - kgOf(a), say: (x, y) => `${Math.abs(kgOf(x) - kgOf(y)).toFixed(2)} kg lighter`, same: () => "weight" },
  { win: (a, b) => tierOf(a) - tierOf(b), say: (x) => `${x.gpuModel} graphics`, same: (x) => `graphics (${x.gpuModel})` },
  { win: (a, b) => gbOf(a.ram) - gbOf(b.ram), say: (x) => `${x.ram} RAM`, same: (x) => `RAM (${x.ram})` },
  { win: (a, b) => gbOf(a.storageCapacity) - gbOf(b.storageCapacity), say: (x) => `${x.storageCapacity} storage`, same: (x) => `storage (${x.storageCapacity})` },
  { win: (a, b) => parseInt(a.refreshRate) - parseInt(b.refreshRate), say: (x) => `${x.refreshRate} screen`, same: (x) => `refresh (${x.refreshRate})` },
];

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
  const verdict = nB ? `The ${short(A)} wins on ${nA} points, the ${short(B)} on ${nB}. Pick by what matters most to you.` : `The ${short(A)} comes out ahead on every point that differs.`;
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
