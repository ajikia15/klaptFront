import { useState } from "react";
import { Link, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { ArrowLeft, BatteryMedium, ChevronDown, Cpu, Monitor, Sparkles, Zap } from "lucide-react";
import { laptopQ } from "./data";
import type { LaptopT } from "@/interfaces/laptopT";
import { Circle, HeartToggle, Pill, Screen, badgeOf, cap, condDot, money } from "./ui";
import { CHECKS, CONDITIONS } from "./content";
import { Todo, WhatsApp } from "./InfoScreens";

const SPECS: [string, (l: LaptopT) => string][] = [
  ["Processor", (l) => `${l.processorModel} · ${l.cores} cores / ${l.threads} threads`],
  ["Graphics", (l) => [l.gpuModel, l.vram && `${l.vram} VRAM`].filter(Boolean).join(" · ")],
  ["Memory", (l) => `${l.ram} ${l.ramType}`],
  ["Storage", (l) => `${l.storageCapacity} ${l.storageType}`],
  ["Screen", (l) => `${l.screenSize} · ${l.screenResolution} · ${l.refreshRate}`],
  ["Keyboard", (l) => l.backlightType],
  ["Weight", (l) => (l.weight ? `${l.weight} kg` : "")],
  ["Year", (l) => String(l.year)],
];

export default function ProductScreen() {
  const { laptopId } = useParams({ from: "/laptop/$laptopId" });
  const { i18n } = useTranslation();
  const { data: l, isError } = useQuery(laptopQ(Number(laptopId)));
  const [shown, setShown] = useState(0);
  const [specs, setSpecs] = useState(false);

  if (isError) return <Screen className="px-5 pt-20 text-center text-mute">This laptop isn't listed any more. <Link to="/search" className="text-ink underline">See the others</Link></Screen>;
  if (!l) return <Screen className="h-[70vh] animate-pulse">{null}</Screen>;

  const lang = i18n.language as keyof LaptopT["description"];
  const desc = l.description?.[lang] || l.description?.en || l.description?.ka || l.description?.ru || l.shortDesc;
  const badge = badgeOf(l);
  const cond = CONDITIONS.find((c) => c.key === l.condition);

  return (
    <Screen className="md:grid md:grid-cols-2 md:items-start md:gap-6 md:px-5 md:pt-4">
      <div>
        <div className="relative z-10 flex justify-between px-[22px] pt-3.5 md:px-0">
          <Circle label="Back" onClick={() => history.back()}>
            <ArrowLeft size={22} strokeWidth={1.7} />
          </Circle>
          <span className="grid size-[50px] place-items-center rounded-full bg-white">
            <HeartToggle id={l.id} />
          </span>
        </div>

        <div className="relative -mt-10 h-[330px] md:mt-0 md:h-[460px]">
          <div className="absolute top-[226px] left-1/2 h-[66px] w-[236px] -translate-x-1/2 rounded-[50%] border border-[#c9c9cc] bg-[radial-gradient(closest-side,rgba(255,255,255,.9),rgba(255,255,255,.15))] md:top-[330px] md:h-[96px] md:w-[360px]" />
          {l.images[shown] && (
            <img
              src={l.images[shown]}
              alt={l.title}
              className="absolute top-[78px] left-1/2 z-[2] max-h-[180px] w-[230px] -translate-x-1/2 object-contain drop-shadow-[0_24px_18px_rgba(0,0,0,.14)] md:top-[70px] md:max-h-[280px] md:w-[360px]"
            />
          )}
          {l.images.length > 1 && (
            <div className="absolute top-24 right-5 z-[3] grid gap-2">
              {l.images.slice(0, 4).map((src, i) => (
                <button
                  key={src}
                  type="button"
                  aria-label={`Photo ${i + 1}`}
                  aria-pressed={i === shown}
                  onClick={() => setShown(i)}
                  className={`grid h-[58px] w-16 place-items-center overflow-hidden rounded-[18px] bg-white p-1.5 ${i === shown ? "ring-2 ring-ink" : ""}`}
                >
                  <img src={src} alt="" className="size-full object-contain" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="relative z-[3] mx-auto flex h-[38px] w-max items-center rounded-full bg-white px-2 text-[12px]" aria-label="Key parts">
          {[
            [Cpu, l.processorModel],
            [Zap, l.gpuModel],
            [Monitor, l.refreshRate],
            [BatteryMedium, l.weight ? `${l.weight} kg` : ""],
          ].map(([Icon, v], i) => {
            const I = Icon as typeof Cpu;
            return (
              <span key={i} title={String(v)} className={`flex items-center gap-1.5 px-3 ${i ? "border-l border-line" : ""}`}>
                <I size={16} strokeWidth={1.7} />
                <span className="hidden md:inline">{v as string}</span>
              </span>
            );
          })}
        </div>
      </div>

      <div className="mt-4 rounded-t-[40px] bg-white px-[22px] pt-3.5 pb-10 md:mt-[78px] md:rounded-[40px] md:pt-8">
        <div className="mx-auto mb-3 h-1 w-[46px] rounded-full bg-[#dedee0] md:hidden" />
        {badge && <Pill>{badge}</Pill>}
        <h1 className="mt-2 text-[26px] font-semibold tracking-[-0.03em]">{l.title}</h1>
        <div className="mt-1 text-base text-[#6b6b70]">
          {l.brand} {l.graphicsType === "Dedicated" ? "laptop with dedicated graphics" : "laptop"}, {l.year}
        </div>
        <div className="mt-1.5 flex items-center gap-2 text-sm text-[#55555a]">
          <span className={`size-[7px] rounded-full ${condDot(l)}`} />
          <span>
            {cap(l.condition)}
            {cond && <span className="text-mute">: {cond.d}</span>}
          </span>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <span className="text-2xl font-bold tracking-tight tabular-nums">{money(l.price)}</span>
        </div>
        <p className="mt-1.5 text-[15px] leading-snug text-[#55555a]">{desc}</p>

        <div className="mt-3 flex items-end justify-between gap-3">
          <div>
            <div className="text-[17px] font-semibold">Configuration</div>
            <div className="mt-2 flex flex-wrap gap-2">
              {[l.ram, `${l.storageCapacity} ${l.storageType}`, l.refreshRate].map((c) => (
                <span key={c} className="inline-flex h-8 items-center rounded-full border border-line px-3 text-[13px] font-medium text-neutral-700">
                  {c}
                </span>
              ))}
            </div>
          </div>
          <button type="button" aria-expanded={specs} onClick={() => setSpecs(!specs)} className="inline-flex shrink-0 items-center gap-1.5 text-sm font-medium">
            All specs <ChevronDown size={16} className={`transition ${specs ? "rotate-180" : ""}`} />
          </button>
        </div>
        {specs && (
          <dl className="mt-3 divide-y divide-line text-sm">
            {SPECS.map(([k, f]) => {
              const v = f(l);
              return v ? (
                <div key={k} className="flex justify-between gap-4 py-2.5">
                  <dt className="text-mute">{k}</dt>
                  <dd className="text-right">{v}</dd>
                </div>
              ) : null;
            })}
          </dl>
        )}

        {/* ponytail: one shop-wide checklist; per-laptop results need a field on the listing. */}
        <div className="mt-5">
          <div className="text-[17px] font-semibold">Tested by us</div>
          <p className="mt-1 text-sm text-[#55555a]">
            We checked the {CHECKS.map((c) => c.t.toLowerCase()).join(", ")} and more before listing it. Anything that isn't perfect is written above.{" "}
            <Link to="/how-we-test" className="underline">
              How we test
            </Link>
          </p>
          <p className="mt-1 text-sm">
            <Todo>this laptop's own test results</Todo>
          </p>
        </div>

        {/* No cart or checkout: the shopper asks the assistant or messages the shop. */}
        <Link
          to="/ask"
          search={{ l: l.id }}
          className="mt-4 flex h-14 items-center justify-center gap-3 rounded-full bg-ink text-lg font-medium text-white transition active:scale-[.98]"
        >
          Ask about this laptop <Sparkles size={20} fill="currentColor" />
        </Link>
        <WhatsApp text={`Hi, I'm interested in the ${l.title} (listing ${l.id})`} className="mt-2 flex h-14 w-full text-lg" />
      </div>
    </Screen>
  );
}
