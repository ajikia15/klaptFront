import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, ChevronRight, Heart, Laptop, Search, SlidersHorizontal, Sparkles, WandSparkles } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { CircleLink, ProductCard, Screen, money } from "./ui";
import { tagIcon, tagsOf, useAllLaptops } from "./data";

const ASKS = ["Under $1,500", "For gaming", "For university", "Thin and light"];

export default function HomeScreen() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [term, setTerm] = useState("");
  const { data: all = [] } = useAllLaptops();
  const tags = tagsOf(all);
  const lead = [...all].filter((l) => l.images[0]).sort((a, b) => b.price - a.price)[0];
  const from = all.length ? Math.min(...all.map((l) => l.price)) : 0;
  const picks = [...all].sort((a, b) => b.id - a.id).slice(0, 4);

  return (
    <Screen>
      <div className="flex items-center gap-3.5 px-5 pt-4">
        <Link to={user ? "/profile" : "/login"} className="grid size-[54px] shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#d9d4cc] to-[#b9b3aa] text-xl font-semibold text-white">
          {user?.username?.[0]?.toUpperCase() ?? "K"}
        </Link>
        <div className="min-w-0 flex-1">
          <div className="text-[15px] text-mute">{user ? "Welcome back" : "Welcome to Kaido"}</div>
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

      {lead && (
        <Link
          to="/search"
          search={{ tag: "gaming" }}
          className="relative mx-5 mt-4 block h-[178px] overflow-hidden rounded-[30px] bg-[linear-gradient(115deg,#15181d_0%,#2c3442_38%,#8d97a6_72%,#e9ebee_100%)] text-white md:h-[260px]"
        >
          <div className="absolute top-[22px] left-[22px] z-10 w-[190px] md:w-[360px]">
            <div className="text-[23px] leading-[1.1] font-semibold tracking-tight md:text-4xl">Gaming laptops, ready to ship.</div>
            <div className="mt-2 text-sm text-white/75 md:text-base">RTX 40-series from {money(from)}.</div>
          </div>
          <img src={lead.images[0]} alt="" className="absolute -right-14 -bottom-8 w-[215px] -rotate-6 drop-shadow-[0_18px_18px_rgba(0,0,0,.35)] md:right-10 md:w-[380px]" />
          <span className="absolute bottom-5 left-[22px] z-10 inline-flex h-[46px] items-center gap-2 rounded-full bg-[#0b0b0c] px-5 text-base font-medium">
            Shop collection <ArrowRight size={20} />
          </span>
        </Link>
      )}

      <div className="mx-5 mt-4 rounded-[28px] bg-white px-4 py-3.5">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-chip">
            <WandSparkles size={20} strokeWidth={1.7} />
          </span>
          <div>
            <div className="text-lg font-semibold tracking-tight">Kaido AI</div>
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

      <div className="flex gap-2 overflow-x-auto px-5 pt-3.5 [scrollbar-width:none]">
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

      <div className="flex items-center justify-between px-5 pt-3.5 pb-2.5">
        <h2 className="text-xl font-semibold tracking-tight">Made for you</h2>
        <Link to="/search" className="inline-flex items-center gap-1 text-base text-[#4a4a4e]">
          See all <ChevronRight size={20} strokeWidth={1.7} />
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-3 px-5 md:grid-cols-4">
        {picks.map((l) => (
          <ProductCard key={l.id} l={l} imgH="h-[100px] md:h-[140px]" />
        ))}
      </div>
    </Screen>
  );
}
