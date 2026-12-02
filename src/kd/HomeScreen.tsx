import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/context/AuthContext";
import type { LaptopT } from "@/interfaces/laptopT";
import { CircleLink, Footer, Icon, ProductCard, Tile, money } from "./ui";
import { SHOP, STEPS } from "./content";
import { FaqList, WhatsApp } from "./InfoScreens";
import { tagLook, tagsOf, useAllLaptops } from "./data";

const ASKS = ["My son starts university", "Gaming, up to 3,000 ₾", "Light, for travel"];
const wrap = "mx-auto w-full max-w-[1100px] px-5";
const h2 = "font-display text-[28px] leading-[1.1] font-bold tracking-[-0.02em] text-balance md:text-[36px]";

export default function HomeScreen() {
  const { data: all = [] } = useAllLaptops();
  // Counts cover everything for sale; pictures only come from listings that have a photo.
  const stock = all.filter((l) => l.stockStatus !== "sold");
  const shown = stock.filter((l) => l.images[0]);
  const tags = tagsOf(stock);
  const prices = stock.map((l) => l.price);
  const lead = [...shown].sort((a, b) => b.price - a.price)[0];
  const sheet = [...shown].sort((a, b) => lines(b).length - lines(a).length)[0];

  return (
    <>
      <Header />
      <Hero count={stock.length} min={Math.min(...prices)} max={Math.max(...prices)} lead={lead} />
      <Uses tags={tags} all={stock} />
      <Shelf tags={tags} all={shown} total={stock.length} />
      {sheet && <Tested l={sheet} />}
      <Buying />
      <section className={`${wrap} grid gap-8 py-14 md:grid-cols-[0.8fr_1.2fr] md:py-20`}>
        <div className="grid content-start gap-3">
          <h2 className={h2}>Questions people ask</h2>
          <Link to="/faq" className="text-[15px] font-semibold underline-offset-4 hover:underline">
            All questions
          </Link>
        </div>
        <FaqList n={4} />
      </section>
      <Footer bar={false} />
    </>
  );
}

const lines = (l: LaptopT) => (l.testResults ?? "").split("\n").filter(Boolean);

function Header() {
  const { user } = useAuth();
  return (
    <header className={`${wrap} flex items-center gap-8 py-4`}>
      <Link to="/" className="font-display text-[24px] font-extrabold tracking-[-0.04em]">
        {SHOP.name}
      </Link>
      <nav className="hidden items-center gap-7 text-[15px] font-medium text-ink-2 md:flex">
        <Link to="/search">Laptops</Link>
        <Link to="/how-we-test">How we test</Link>
        <Link to="/how-to-buy">How buying works</Link>
        <Link to="/faq">Questions</Link>
      </nav>
      <div className="ml-auto flex gap-2">
        <CircleLink label="Saved laptops" to={user ? "/favorites" : "/login"}>
          <Icon name="favorite" className="text-[22px]" />
        </CircleLink>
        <CircleLink label={user ? "Your account" : "Log in"} to={user ? "/profile" : "/login"}>
          <Icon name="person" className="text-[22px]" />
        </CircleLink>
      </div>
    </header>
  );
}

// ponytail: STAND-IN hero. The owner chose the assistant's search box (spec option A) only as a placeholder;
// the real hero gets designed separately, so nothing else should copy this layout.
function Hero({ count, min, max, lead }: { count: number; min: number; max: number; lead?: LaptopT }) {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const ask = (text: string) => navigate({ to: "/ask", search: { q: text.trim() || undefined } });
  return (
    <section className="bg-gradient-to-b from-sky to-canvas">
      <div className={`${wrap} grid grid-cols-[minmax(0,1fr)] items-center gap-10 py-12 md:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] md:py-20`}>
        <div className="grid gap-6">
          <h1 className="font-display text-[40px] leading-[1.03] font-extrabold tracking-[-0.035em] text-balance md:text-[58px]">
            Laptops in Tbilisi, tested before they go on sale
          </h1>
          {count > 0 && (
            <p className="max-w-[46ch] text-[17px] leading-relaxed text-ink-2">
              {count} laptops from {money(min)} to {money(max)}. Tell our shop assistant what you need it for, and it picks the ones that fit.
            </p>
          )}
          <form
            className="flex max-w-[560px] items-center gap-2.5 rounded-[21px] bg-white p-2.5 shadow-[inset_0_0_0_1px_var(--color-line),0_12px_32px_-16px_rgb(16_18_24/0.25)] focus-within:shadow-[inset_0_0_0_2px_var(--color-acc),0_12px_32px_-16px_rgb(16_18_24/0.25)]"
            onSubmit={(e) => {
              e.preventDefault();
              ask(q);
            }}
          >
            <Tile c="t-sky" icon="forum" size={42} />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="What do you need a laptop for?"
              placeholder="What is it for?"
              className="w-0 min-w-0 flex-1 bg-transparent text-base font-medium text-ink outline-none placeholder:text-mute"
            />
            <Link to="/ask" aria-label="Talk to the assistant" className="grid size-[42px] shrink-0 place-items-center rounded-[11px] bg-chip text-ink-2">
              <Icon name="mic" className="text-[21px]" />
            </Link>
            <button type="submit" aria-label="Ask" className="grid size-[42px] shrink-0 place-items-center rounded-[11px] bg-acc text-white">
              <Icon name="arrow_upward" className="text-[21px]" />
            </button>
          </form>
          <div className="flex flex-wrap gap-2">
            {ASKS.map((a) => (
              <button key={a} type="button" onClick={() => ask(a)} className="kd-pill plain h-9 text-[13.5px]">
                {a}
              </button>
            ))}
          </div>
        </div>
        {lead && (
          <Link to="/laptop/$laptopId" params={{ laptopId: String(lead.id) }} className="grid place-items-center">
            <img src={lead.images[0]} alt={lead.title} className="max-h-[420px] w-full object-contain drop-shadow-[0_30px_40px_rgb(16_18_24/0.18)]" />
          </Link>
        )}
      </div>
    </section>
  );
}

function Uses({ tags, all }: { tags: string[]; all: LaptopT[] }) {
  const n = (t: string) => all.filter((l) => l.tag?.includes(t)).length;
  return (
    <section className={`${wrap} grid gap-8 py-14 md:py-16`}>
      <h2 className={h2}>What do you need it for?</h2>
      <div className="grid grid-cols-3 gap-x-3 gap-y-7 sm:grid-cols-6">
        <UseLink to="/search" c="t-blue" icon="storefront" t="All laptops" n={all.length} />
        {tags.slice(0, 5).map((t) => {
          const look = tagLook(t);
          return <UseLink key={t} to="/search" search={{ tag: t }} c={look.c} icon={look.icon} t={look.t} n={n(t)} />;
        })}
      </div>
    </section>
  );
}

const UseLink = ({ c, icon, t, n, ...to }: { c: string; icon: string; t: string; n: number; to: "/search"; search?: { tag: string } }) => (
  <Link {...to} className="grid justify-items-center gap-2.5 text-center">
    <Tile c={c} icon={icon} size={68} />
    <span className="grid gap-0.5">
      <span className="text-[15px] font-semibold">{t}</span>
      <span className="text-[13px] text-mute">{n} laptops</span>
    </span>
  </Link>
);

function Shelf({ tags, all, total }: { tags: string[]; all: LaptopT[]; total: number }) {
  const [tag, setTag] = useState<string | null>(null);
  const ls = [...all]
    .filter((l) => !tag || l.tag?.includes(tag))
    .sort((a, b) => b.id - a.id)
    .slice(0, 8);
  return (
    <section className={`${wrap} grid gap-6 py-14 md:py-16`}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 className={h2}>On the shelf now</h2>
        <Link to="/search" className="kd-btn-white sm">
          See all {total} laptops
        </Link>
      </div>
      <div className="-mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none]">
        <button type="button" aria-pressed={!tag} onClick={() => setTag(null)} className="kd-pill plain shrink-0">
          All
        </button>
        {tags.map((t) => {
          const look = tagLook(t);
          return (
            <button key={t} type="button" aria-pressed={tag === t} onClick={() => setTag(tag === t ? null : t)} className="kd-pill shrink-0">
              <Tile c={look.c} icon={look.icon} size={28} />
              {look.t}
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {ls.map((l) => (
          <ProductCard key={l.id} l={l} />
        ))}
      </div>
    </section>
  );
}

// A real laptop's test results, as they appear on its page.
function Tested({ l }: { l: LaptopT }) {
  return (
    <section className={`${wrap} py-14 md:py-16`}>
      <div className="grid items-center gap-10 rounded-[32px] bg-white p-6 md:grid-cols-2 md:p-12">
        <div className="grid content-start gap-5">
          <Icon name="verified" className="text-[44px] text-[#0e8f9e]" />
          <h2 className={h2}>Every laptop is tested before it goes on sale</h2>
          <p className="max-w-[48ch] text-[16px] leading-relaxed text-ink-2">
            We check each one ourselves: every key, the whole screen, and the graphics under load. What we find goes on the laptop's page, including anything that isn't perfect.
          </p>
          <Link to="/how-we-test" className="kd-btn-white justify-self-start">
            How we test
          </Link>
        </div>
        <Link to="/laptop/$laptopId" params={{ laptopId: String(l.id) }} className="grid gap-5 rounded-[24px] bg-chip p-5 md:p-6">
          <div className="flex items-center gap-4">
            <span className="grid h-[84px] w-[120px] shrink-0 place-items-center rounded-[16px] bg-white">
              <img src={l.images[0]} alt={l.title} className="max-h-[78%] max-w-[84%] object-contain" />
            </span>
            <span className="grid gap-0.5">
              <span className="font-display text-[17px] font-semibold tracking-[-0.01em]">{l.title}</span>
              <span className="font-display text-[16px] font-bold tabular-nums">{money(l.price)}</span>
            </span>
          </div>
          <ul className="grid gap-2.5">
            {lines(l).map((x) => (
              <li key={x} className="flex items-center gap-3 rounded-[14px] bg-white px-4 py-3 text-[15px]">
                <Icon name="check" className="text-[20px] text-ok" />
                {x}
              </li>
            ))}
          </ul>
        </Link>
      </div>
    </section>
  );
}

function Buying() {
  return (
    <section className={`${wrap} grid gap-8 py-14 md:py-16`}>
      <div className="grid gap-3">
        <h2 className={h2}>How buying works</h2>
        <p className="max-w-[52ch] text-[16px] leading-relaxed text-ink-2">No checkout and no payment online. You see the laptop first and pay only if you like it.</p>
      </div>
      <ol className="grid gap-3 sm:grid-cols-2 md:grid-cols-4">
        {STEPS.map((s, i) => (
          <li key={s.t} className="grid content-start gap-2 rounded-[24px] bg-white p-5">
            <span className="font-display text-[32px] leading-none font-extrabold text-acc-hi">{i + 1}</span>
            <span className="pt-2 font-display text-[17px] font-bold tracking-[-0.01em]">{s.t}</span>
            <span className="text-[15px] leading-snug text-ink-2">{s.d}</span>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-3">
        <Link to="/ask" className="kd-btn">
          <Icon name="forum" />
          Ask the assistant
        </Link>
        <WhatsApp text="Hi, I'm looking for a laptop" />
      </div>
    </section>
  );
}
