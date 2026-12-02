import { useState } from "react";
import { Link, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Check, ChevronDown, Eye, MessageCircle, Tag, Truck } from "lucide-react";
import { laptopQ, useAllLaptops } from "./data";
import type { LaptopT } from "@/interfaces/laptopT";
import { Circle, HeartToggle, Icon, Screen, Tile, condLabel, money } from "./ui";
import { CHECKS, CONDITIONS, waLink } from "./content";

// Laptop page, design board round 4 A (locked 2026-11-29, https://claude.ai/artifact/A2nD54t2nLEG5AegWErLaA):
// a plain grey photo stage, a white drawer over it, spec cards in the orb's colours, a quiet bar at the bottom.

const SPECS: [string, (l: LaptopT) => string][] = [
  ["Processor", (l) => `${l.processorModel}, ${l.cores} cores`],
  ["Graphics", (l) => [l.gpuModel, l.vram].filter(Boolean).join(", ")],
  ["Memory", (l) => `${l.ram} ${l.ramType}`],
  ["Storage", (l) => `${l.storageCapacity} ${l.storageType}`],
  ["Screen", (l) => `${l.screenSize}, ${l.screenResolution}, ${l.refreshRate}`],
  ["Keyboard", (l) => l.backlightType],
  ["Weight", (l) => (l.weight ? `${l.weight} kg` : "")],
  ["Year", (l) => String(l.year)],
];

const num = (s: string) => parseFloat(s) || 0;

type Card = { label: string; icon: string; pre?: string; big: string; unit?: string; hint: string };

// ponytail: plain-words hints from simple thresholds on the listing's own fields; tune the cut-offs here.
function cardsOf(l: LaptopT): Card[] {
  const gpu = /^(RTX|GTX|RX)\s*(.+)$/i.exec(l.gpuModel);
  const tier = Number(/(\d{4})/.exec(l.gpuModel)?.[1] ?? 0) % 100;
  const intel = /i(\d)-(\d{2})/.exec(l.processorModel);
  const ryzen = /Ryzen\s*(\d)/i.exec(l.processorModel);
  const ram = num(l.ram);
  const tb = /TB/i.test(l.storageCapacity);
  const disk = num(l.storageCapacity);
  const hz = num(l.refreshRate);
  const kg = num(l.weight ?? "");
  const cards: Card[] = [
    {
      label: "Graphics",
      icon: "/3d/spec-graphics.webp",
      ...(l.graphicsType === "Integrated" ? { big: "Built-in" } : gpu ? { pre: gpu[1].toUpperCase(), big: gpu[2] } : { big: l.gpuModel }),
      hint:
        l.graphicsType === "Integrated" ? "Everyday tasks and video" : tier >= 80 ? "Top graphics for any game" : tier >= 60 ? "New games at high settings" : tier >= 50 ? "Most games at good settings" : "Lighter and older games",
    },
    {
      label: "Processor",
      icon: "/3d/spec-processor.webp",
      ...(intel ? { big: `i${intel[1]}`, unit: `${intel[2]}th gen` } : ryzen ? { pre: "Ryzen", big: ryzen[1] } : { big: l.processorModel }),
      hint: l.cores >= 12 ? "Fast with heavy apps" : l.cores >= 8 ? "Quick with many apps open" : "Smooth for everyday work",
    },
    { label: "Memory", icon: "/3d/spec-memory.webp", big: String(ram), unit: "GB", hint: ram >= 32 ? "Heavy work and lots of apps" : ram >= 16 ? "Lots of tabs at once" : "Everyday tasks" },
    {
      label: "Storage",
      icon: "/3d/spec-storage.webp",
      big: String(disk),
      unit: tb ? "TB" : "GB",
      hint: tb ? "Room for big games" : disk >= 512 ? "Room for a few big games" : "Apps and documents",
    },
    { label: "Screen", icon: "/3d/spec-screen.webp", big: String(hz), unit: "Hz", hint: hz >= 120 ? `Smooth motion, ${l.screenSize}` : `${l.screenSize} screen` },
  ];
  if (kg) cards.push({ label: "Weight", icon: "/3d/spec-weight.webp", big: String(kg), unit: "kg", hint: kg < 1.8 ? "Light to carry every day" : kg < 2.3 ? "Fine to carry now and then" : "Best on a desk" });
  return cards;
}

const GOOD_FOR: Record<string, string> = { gaming: "Gaming", productivity: "Work and study", portable: "Carrying around" };

export default function ProductScreen() {
  const { laptopId } = useParams({ from: "/laptop/$laptopId" });
  const { data: l, isError } = useQuery(laptopQ(Number(laptopId)));
  const [shown, setShown] = useState(0);
  const [condOpen, setCondOpen] = useState(false);
  const [specsOpen, setSpecsOpen] = useState(false);
  const { data: all = [] } = useAllLaptops();

  if (isError) return <Screen className="px-5 pt-20 text-center text-mute">This laptop isn't listed any more. <Link to="/search" className="text-ink underline">See the others</Link></Screen>;
  if (!l) return <Screen className="h-[70vh] animate-pulse">{null}</Screen>;

  const cond = CONDITIONS.find((c) => c.key === l.condition);
  const isNew = l.condition === "new";
  const condName = cond?.t ?? l.condition;
  const found = (l.testResults ?? "").split("\n").map((t) => t.trim()).filter(Boolean);
  const know = l.graphicsType === "Dedicated" ? [`The ${l.gpuModel} is hungry on the battery, so plan to game plugged in.`] : [];
  const goodFor = (l.tag ?? []).map((t) => GOOD_FOR[t]).filter(Boolean);
  // Same brand and model, still on sale: shown as one selectable row each, this one marked.
  const same = all.filter((o) => o.brand === l.brand && o.model === l.model && (o.id === l.id || o.stockStatus === "in stock")).sort((a, b) => a.price - b.price);
  const wa = waLink(`Hi, I'm interested in the ${l.title} (listing ${l.id})`);

  return (
    <Screen bar className="md:grid md:grid-cols-[minmax(0,1fr)_440px] md:items-start md:gap-6 md:px-5 md:pt-4">
      <div className="sticky top-0 h-[410px] bg-gradient-to-b from-[#f6f6f7] to-[#ececee] md:top-4 md:h-[640px] md:overflow-hidden md:rounded-[36px]">
        <div className="absolute inset-x-[18px] top-3.5 z-10 flex justify-between">
          <Circle label="Back" onClick={() => history.back()}>
            <ArrowLeft size={22} strokeWidth={1.7} />
          </Circle>
          <span className="grid size-[50px] place-items-center rounded-full bg-white">
            <HeartToggle id={l.id} />
          </span>
        </div>
        {l.images[shown] && (
          <img
            src={l.images[shown]}
            alt={l.title}
            className="absolute top-[78px] left-1/2 max-h-[210px] w-[300px] -translate-x-1/2 object-contain drop-shadow-[0_24px_18px_rgba(0,0,0,.14)] md:top-[120px] md:max-h-[360px] md:w-[min(540px,82%)]"
          />
        )}
        {found.length > 0 && (
          <span className="absolute bottom-4 left-4 z-10 inline-flex h-[30px] items-center gap-1.5 rounded-full bg-white pr-3 pl-1.5 text-[13px] font-semibold shadow-[0_1px_2px_rgba(16,18,24,.1)] md:bottom-6 md:left-6">
            <Icon name="verified" className="text-[18px] text-[#0e8f9e]" />
            Tested by Kaido
          </span>
        )}
        {l.images.length > 1 && (
          <div className="absolute inset-x-0 top-[300px] flex justify-center gap-2 md:top-auto md:bottom-6">
            {l.images.slice(0, 5).map((src, i) => (
              <button
                key={src + i}
                type="button"
                aria-label={`Photo ${i + 1}`}
                aria-pressed={i === shown}
                onClick={() => setShown(i)}
                className={`grid h-[46px] w-[58px] place-items-center rounded-[14px] border-2 bg-white p-1 md:h-14 md:w-[72px] ${i === shown ? "border-ink" : "border-white"}`}
              >
                <img src={src} alt="" className="size-full object-contain" />
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="relative z-[1] -mt-6 rounded-t-[36px] bg-white px-[22px] pt-3 pb-8 shadow-[0_-10px_30px_rgba(0,0,0,.04)] md:mt-0 md:rounded-[36px] md:px-7 md:pt-7 md:pb-0 md:shadow-none">
        <div className="mx-auto mb-3.5 h-1 w-[46px] rounded-full bg-[#dedee0] md:hidden" />
        <h1 className="text-[28px] font-semibold tracking-[-0.03em]">{l.title}</h1>
        <div className="mt-1 text-base text-[#6b6b70]">
          {l.tag?.includes("gaming") ? "Gaming laptop" : "Laptop"}, {l.year} model
        </div>

        <div className="mt-4 rounded-[18px] bg-chip">
          <button type="button" aria-expanded={condOpen} onClick={() => setCondOpen(!condOpen)} className="flex min-h-[52px] w-full items-center gap-2.5 px-4 text-left text-base">
            <span className="flex-1">
              <strong className="font-semibold">{condName}.</strong> {cond?.d}
            </span>
            <ChevronDown size={20} strokeWidth={1.8} className={`shrink-0 transition ${condOpen ? "rotate-180" : ""}`} />
          </button>
          {condOpen && (
            <div className="px-4 pb-4 text-[15px] leading-snug">
              <p>{isNew ? "You look it over yourself before you pay." : "Here is what we look at before a laptop goes on sale."}</p>
              {!isNew && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {CHECKS.map((c) => (
                    <span key={c.t} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white px-3 text-[13.5px]">
                      <Check size={14} strokeWidth={2.6} className="text-ok" /> {c.t} checked
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {found.length > 0 && (
          <section className="mt-[18px]">
            <div className="flex items-center gap-3">
              <Tile c="t-teal" icon="verified" size={44} />
              <div>
                <h2 className="font-display text-lg leading-tight font-bold tracking-[-0.01em]">Tested by Kaido</h2>
                <p className="text-sm leading-snug text-mute">We checked it ourselves before it went on sale. What we found:</p>
              </div>
            </div>
            <ul className="mt-3 grid grid-cols-2 gap-2.5">
              {found.map((f) => (
                <li key={f} className="grid content-start gap-2.5 rounded-2xl bg-chip px-3.5 pt-3.5 pb-4">
                  <Icon name="check" className="text-xl text-[#0f8a4f]" />
                  <span className="text-[14.5px] leading-snug font-semibold">{f}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {same.length > 1 && (
          <section className="mt-6">
            <h2 className="mb-2.5 font-display text-[15px] font-bold">Also in the shop</h2>
            <div className="grid gap-2">
              {same.map((v) => {
                const on = v.id === l.id;
                const row = `grid grid-cols-[20px_minmax(0,1fr)_auto] items-center gap-3 rounded-[calc(28px*.26+6px)] px-3.5 py-3 text-[14.5px] ${
                  on ? "bg-acc/[.06] shadow-[inset_0_0_0_1px_rgb(27_29_35/.25)]" : "bg-white shadow-[inset_0_0_0_1px_var(--color-line)]"
                }`;
                const body = (
                  <>
                    <span className={`size-[18px] rounded-full ${on ? "shadow-[inset_0_0_0_5px_var(--color-acc)]" : "shadow-[inset_0_0_0_1.5px_#c3c8d2]"}`} />
                    <span className="min-w-0">
                      <b className="font-semibold">{condLabel(v)}</b>
                      {[v.gpuModel, v.ram, v.processorModel].filter(Boolean).map((t) => ` · ${t}`)}
                    </span>
                    <span className="font-display font-bold tabular-nums">{money(v.price)}</span>
                  </>
                );
                return on ? (
                  <div key={v.id} aria-current="true" className={row}>
                    {body}
                  </div>
                ) : (
                  <Link key={v.id} to="/laptop/$laptopId" params={{ laptopId: String(v.id) }} className={row}>
                    {body}
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        <div className="-mx-[22px] mt-[18px] flex gap-2.5 overflow-x-auto px-[22px] pb-1 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-3 md:gap-2 md:overflow-visible md:px-0">
          {cardsOf(l).map((c, i) => (
            <div
              key={c.label}
              // The 3D icons stay by the owner's choice (2026-12-02), even though they're outside the tile language.
              className={`flex h-[168px] w-[150px] shrink-0 flex-col justify-between rounded-[26px] p-3.5 md:h-auto md:min-h-[150px] md:w-auto md:gap-3 md:rounded-[22px] md:p-3 ${
                i ? "bg-[#f3f3f4]" : "bg-[radial-gradient(130%_120%_at_100%_0%,#dfe6fb_0%,#ebe7fb_45%,#f3f4f6_100%)]"
              }`}
            >
              <div className="flex items-start justify-between gap-1.5">
                <span className="text-[15px] leading-tight font-medium md:text-[13.5px]">{c.label}</span>
                <span className="grid size-[52px] shrink-0 place-items-center rounded-full bg-white md:size-10">
                  <img src={c.icon} alt="" className="size-10 object-contain md:size-8" />
                </span>
              </div>
              <div>
                <div className="flex items-baseline gap-1 whitespace-nowrap">
                  {c.pre && <span className="text-[13px] font-semibold">{c.pre}</span>}
                  <span className={`leading-none font-semibold tracking-[-0.04em] ${c.big.length > 5 ? "text-2xl" : "text-[38px] md:text-[30px]"}`}>{c.big}</span>
                  {c.unit && <span className="text-sm font-medium">{c.unit}</span>}
                </div>
                <div className="mt-1.5 text-xs leading-snug text-[#6b6b70]">{c.hint}</div>
              </div>
            </div>
          ))}
        </div>

        {know.length > 0 && (
          <>
            <h2 className="mt-[26px] mb-2.5 text-[17px] font-semibold">Good to know</h2>
            <div className="grid gap-2 text-[15px] leading-snug text-[#333336]">
              {know.map((k) => (
                <p key={k}>{k}</p>
              ))}
            </div>
          </>
        )}

        <div className="mt-[22px] grid grid-cols-3 gap-2 border-y border-line py-3.5 text-center text-[12.5px] leading-tight text-[#55555a]">
          {[
            [Eye, "See it before you pay"],
            [Truck, "We bring it to you in Tbilisi"],
            [Tag, "Best prices"],
          ].map(([Icon, t]) => {
            const I = Icon as typeof Eye;
            return (
              <div key={t as string} className="flex flex-col items-center gap-1.5">
                <I size={22} strokeWidth={1.6} className="text-ink" />
                {t as string}
              </div>
            );
          })}
        </div>

        <button type="button" aria-expanded={specsOpen} onClick={() => setSpecsOpen(!specsOpen)} className="mt-1 flex h-[54px] w-full items-center justify-between border-b border-line text-base font-semibold">
          All specs <ChevronDown size={20} strokeWidth={1.8} className={`transition ${specsOpen ? "rotate-180" : ""}`} />
        </button>
        {specsOpen && (
          <dl className="text-sm">
            {SPECS.map(([k, f]) => {
              const v = f(l);
              return v ? (
                <div key={k} className="flex justify-between gap-3 border-b border-line py-2.5">
                  <dt className="text-[#6b6b70]">{k}</dt>
                  <dd className="text-right">{v}</dd>
                </div>
              ) : null;
            })}
          </dl>
        )}

        {goodFor.length > 0 && (
          <>
            <h2 className="mt-6 mb-2.5 text-[17px] font-semibold">Good for</h2>
            <div className="flex flex-wrap gap-2">
              {goodFor.map((g) => (
                <span key={g} className="inline-flex h-9 items-center rounded-full bg-[#f2f2f2] px-3.5 text-sm">
                  {g}
                </span>
              ))}
            </div>
          </>
        )}

        {/* Fixed at the bottom on phones; the foot of the panel on desktop. No cart: ask the assistant or message the shop. */}
        <div className="fixed inset-x-0 bottom-0 z-20 flex items-center gap-2.5 border-t border-line bg-white/95 px-4 pt-3 pb-[max(22px,env(safe-area-inset-bottom))] backdrop-blur-lg md:sticky md:-mx-7 md:mt-6 md:px-7 md:pb-5">
          <div className="min-w-0 sm:flex-1">
            <div className="font-display text-[22px] font-extrabold tracking-tight whitespace-nowrap text-[#0f8a4f] tabular-nums">{money(l.price)}</div>
            <div className="truncate text-[12.5px] text-[#6b6b70] max-sm:hidden">
              {l.title}, {condName.toLowerCase()}
            </div>
          </div>
          <Link to="/ask" search={{ l: l.id }} className="kd-btn ml-auto max-sm:!px-4">
            <Icon name="chat" />
            Ask about this laptop
          </Link>
          {wa && (
            <a href={wa} target="_blank" rel="noreferrer" aria-label="Message us on WhatsApp" className="kd-btn wa !px-0 size-12">
              <MessageCircle size={22} strokeWidth={2} />
            </a>
          )}
        </div>
      </div>
    </Screen>
  );
}
