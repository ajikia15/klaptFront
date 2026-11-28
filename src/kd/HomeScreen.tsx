import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Heart, Laptop, Search, SlidersHorizontal, Sparkles, WandSparkles } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import type { LaptopT } from "@/interfaces/laptopT";
import { CircleLink, ProductCard, Screen } from "./ui";
import { SHOP, TRUST } from "./content";
import { Checks, Conditions, FaqList, Items, Section, Steps, WhatsApp } from "./InfoScreens";
import { tagIcon, tagsOf, useAllLaptops } from "./data";

const ASKS = ["Under 2,000 ₾", "For gaming", "For university", "Thin and light"];

export default function HomeScreen() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [term, setTerm] = useState("");
  const { data: all = [] } = useAllLaptops();
  const tags = tagsOf(all);
  const picks = [...all].sort((a, b) => b.id - a.id).slice(0, 4);
  const gaming = all.filter((l) => l.tag?.includes("gaming")).slice(0, 4);

  return (
    <Screen>
      <div className="flex items-center gap-3.5 px-5 pt-4">
        <Link to={user ? "/profile" : "/login"} className="grid size-[54px] shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#d9d4cc] to-[#b9b3aa] text-xl font-semibold text-white">
          {user?.username?.[0]?.toUpperCase() ?? SHOP.name[0]}
        </Link>
        <div className="min-w-0 flex-1">
          <div className="text-[15px] text-mute">{user ? "Welcome back" : `Welcome to ${SHOP.name}`}</div>
          <div className="truncate text-[21px] font-semibold tracking-tight">{user ? `Hey, ${user.username}!` : "Find your laptop"}</div>
        </div>
        <CircleLink label="Saved laptops" to={user ? "/favorites" : "/login"}>
          <Heart size={22} strokeWidth={1.7} />
        </CircleLink>
      </div>

      <form
        className="flex items-center gap-2.5 px-5 pt-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          navigate({ to: "/search", search: { term: term.trim() || undefined } });
        }}
      >
        <label className="flex h-[50px] min-w-0 flex-1 items-center gap-2.5 rounded-full bg-white px-5 text-[#7d7d82]">
          <Search size={22} strokeWidth={1.7} />
          <input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Search laptops, brands…" aria-label="Search laptops" className="min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-[#7d7d82]" />
        </label>
        <CircleLink label="Browse categories" to="/explore">
          <SlidersHorizontal size={22} strokeWidth={1.7} />
        </CircleLink>
      </form>

      <div className="mx-5 mt-4 rounded-[28px] bg-white px-4 py-3.5">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-chip">
            <WandSparkles size={20} strokeWidth={1.7} />
          </span>
          <div>
            <div className="text-lg font-semibold tracking-tight">{SHOP.name} AI</div>
            <div className="text-xs text-mute">Find the right laptop for you</div>
          </div>
        </div>
        <Link to="/ask" className="mt-3 flex h-9 items-center gap-2.5 rounded-full bg-ink px-4 text-sm text-white">
          <Sparkles size={15} fill="currentColor" /> Tell us what you're looking for…
        </Link>
        <div className="mt-2 flex gap-1.5 overflow-hidden">
          {ASKS.map((q) => (
            <Link key={q} to="/ask" search={{ q }} className="inline-flex h-[26px] shrink-0 items-center rounded-full bg-chip px-3 text-[11.5px] text-[#6b6b70]">
              {q}
            </Link>
          ))}
        </div>
      </div>

      <WhatsApp text="Hi, I'm looking for a laptop" className="mx-5 mt-3" />

      <Section title="Why buy here">
        <Items items={TRUST} />
      </Section>

      <h2 className="px-5 pt-8 text-xl font-semibold tracking-tight">What do you need it for?</h2>
      <div className="flex gap-2 overflow-x-auto px-5 pt-3 [scrollbar-width:none]">
        <Link to="/search" className="inline-flex h-[60px] shrink-0 items-center gap-2.5 rounded-full bg-ink pr-7 pl-6 text-lg font-semibold text-white">
          <Laptop size={22} strokeWidth={1.7} /> All
        </Link>
        {tags.map((t) => {
          const Icon = tagIcon(t);
          return (
            <Link key={t} to="/search" search={{ tag: t }} className="grid size-[60px] shrink-0 place-content-center justify-items-center gap-1 rounded-full bg-white text-[8.5px] font-semibold capitalize">
              <Icon size={20} strokeWidth={1.7} />
              {t}
            </Link>
          );
        })}
      </div>

      <Section title="Just tested" more={{ to: "/search", label: "See all" }}>
        <Cards ls={picks} />
      </Section>
      {gaming.length > 0 && (
        <Section title="Best for gaming" more={{ to: "/search", search: { tag: "gaming" }, label: "See all" }}>
          <Cards ls={gaming} />
        </Section>
      )}
      <Section title="How we test every laptop" more={{ to: "/how-we-test", label: "More" }}>
        <Checks />
      </Section>
      <Section title="What New, Like new and Used mean">
        <Conditions />
      </Section>
      <Section title="How buying works" more={{ to: "/how-to-buy", label: "More" }}>
        <Steps />
      </Section>
      <Section title="Questions people ask" more={{ to: "/faq", label: "All questions" }}>
        <FaqList n={4} />
      </Section>
    </Screen>
  );
}

const Cards = ({ ls }: { ls: LaptopT[] }) => (
  <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
    {ls.map((l) => (
      <ProductCard key={l.id} l={l} imgH="h-[100px] md:h-[140px]" />
    ))}
  </div>
);
