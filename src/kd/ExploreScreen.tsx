import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { CircleLink, Pill, Screen, cap } from "./ui";
import { tagsOf, useAllLaptops } from "./data";
import Orb from "./Orb";

export default function ExploreScreen() {
  const navigate = useNavigate();
  const [term, setTerm] = useState("");
  const { data: all = [] } = useAllLaptops();
  // Each tag's card shows a different listing's photo where it can.
  const used = new Set<number>();
  const cards = tagsOf(all).map((t) => {
    const withTag = all.filter((l) => l.tag?.includes(t) && l.images[0]);
    const l = withTag.find((x) => !used.has(x.id)) ?? withTag[0];
    if (l) used.add(l.id);
    return { t, img: l?.images[0] };
  });
  const newest = [...all].filter((l) => l.images[0]).sort((a, b) => b.id - a.id)[0];

  return (
    <Screen>
      <div className="flex items-center justify-between pt-3 pr-5 pl-[22px]">
        <h1 className="text-[34px] font-bold tracking-[-0.035em]">Explore</h1>
        <CircleLink label="Close" to="/">
          <X size={22} strokeWidth={1.7} />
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
          <input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Search laptops…" aria-label="Search laptops" className="min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-[#7d7d82]" />
        </label>
        <CircleLink label="All laptops" to="/search">
          <SlidersHorizontal size={22} strokeWidth={1.7} />
        </CircleLink>
      </form>

      <div className="grid grid-cols-2 gap-4 px-5 pt-[18px] md:grid-cols-3 lg:grid-cols-4">
        {cards.map(({ t, img }) => (
          <Tile key={t} title={cap(t)} img={img} to={{ tag: t }} cta="Shop now" />
        ))}
        {newest && <Tile title="New arrivals" img={newest.images[0]} to={{}} cta="New" />}
      </div>

      <Link to="/ask" className="relative mx-5 mt-[18px] flex h-[120px] items-center overflow-hidden rounded-[30px] bg-white px-[22px]">
        <div className="min-w-0 flex-1">
          <div className="text-[22px] font-semibold tracking-tight">Not sure what to pick?</div>
          <div className="mt-1.5 max-w-[220px] text-[15px] leading-snug text-[#6b6b70]">Ask Kaido AI and it finds one in stock.</div>
        </div>
        <Orb size={96} />
      </Link>
    </Screen>
  );
}

function Tile({ title, img, to, cta }: { title: string; img?: string; to: { tag?: string }; cta: string }) {
  return (
    <Link to="/search" search={to} className="group relative block h-[196px] overflow-hidden rounded-[30px] bg-white px-4 pt-[18px] pb-3.5 md:h-[240px]">
      <div className="text-base font-semibold tracking-tight">{title}</div>
      {img && <img src={img} alt="" className="absolute top-[52%] left-1/2 max-h-[96px] w-[132px] -translate-x-1/2 -translate-y-1/2 object-contain transition group-hover:scale-[1.04] md:max-h-[130px] md:w-[170px]" />}
      <Pill className="absolute right-3.5 bottom-3.5 h-6 text-[10.5px]">{cta}</Pill>
    </Link>
  );
}
