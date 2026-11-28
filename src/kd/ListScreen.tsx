import { useState } from "react";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowUpDown, Search } from "lucide-react";
import type { LaptopT } from "@/interfaces/laptopT";
import { Circle, ProductCard, Screen, cap } from "./ui";
import { searchQ, tagsOf, useAllLaptops } from "./data";

const SORTS = [
  { label: "Newest", fn: (a: LaptopT, b: LaptopT) => b.id - a.id },
  { label: "Price: low to high", fn: (a: LaptopT, b: LaptopT) => a.price - b.price },
  { label: "Price: high to low", fn: (a: LaptopT, b: LaptopT) => b.price - a.price },
];

export default function ListScreen() {
  const { term, tag } = useSearch({ from: "/search" });
  const navigate = useNavigate({ from: "/search" });
  const [sort, setSort] = useState(0);
  const { data: all = [] } = useAllLaptops();
  // ponytail: first 100 matches, sorted here; server-side sort and paging when the shop outgrows it.
  const { data } = useQuery(searchQ(term, tag));
  const list = [...((data?.data as LaptopT[]) ?? [])].sort(SORTS[sort].fn);
  const title = tag ? `${cap(tag)} laptops` : "Laptops";

  return (
    <Screen>
      <div className="flex items-center gap-3.5 pt-3 pr-5 pl-4">
        <Circle label="Back" onClick={() => history.back()}>
          <ArrowLeft size={22} strokeWidth={1.7} />
        </Circle>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[28px] font-bold tracking-[-0.03em]">{title}</h1>
          <div className="text-[15px] text-[#6b6b70]">{data ? `${data.total} ${data.total === 1 ? "product" : "products"}` : " "}</div>
        </div>
      </div>

      {/* Design board C1: the search is always there, the categories are pills under it. */}
      <form
        className="px-4 pt-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          const v = new FormData(e.currentTarget).get("term")?.toString().trim();
          navigate({ search: (s) => ({ ...s, term: v || undefined }) });
        }}
      >
        <label className="flex h-[50px] items-center gap-2.5 rounded-full bg-white px-[18px] text-[#7d7d82]">
          <Search size={20} strokeWidth={1.7} />
          <input key={term} name="term" type="search" defaultValue={term} placeholder="Search laptops" aria-label="Search laptops" className="min-w-0 flex-1 bg-transparent text-base text-ink outline-none" />
        </label>
      </form>

      <div className="flex gap-2 overflow-x-auto px-4 pt-3 [scrollbar-width:none]">
        {[undefined, ...tagsOf(all)].map((t) => (
          <Link
            key={t ?? "all"}
            to="/search"
            search={(s) => ({ ...s, tag: t })}
            className={`inline-flex h-10 shrink-0 items-center rounded-full px-4 text-sm font-medium ${t === tag ? "bg-ink text-white" : "bg-white"}`}
          >
            {t ? cap(t) : "All"}
          </Link>
        ))}
      </div>

      <div className="flex gap-2 px-4 pt-3.5">
        <button type="button" onClick={() => setSort((sort + 1) % SORTS.length)} className="inline-flex h-[34px] items-center gap-1.5 rounded-full bg-white px-3 text-[12.5px] font-semibold">
          <ArrowUpDown size={15} strokeWidth={1.8} /> {SORTS[sort].label}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2.5 px-4 pt-3.5 md:grid-cols-3 lg:grid-cols-4">
        {list.map((l) => (
          <ProductCard key={l.id} l={l} />
        ))}
      </div>
      {data && !list.length && <p className="px-5 pt-10 text-center text-mute">Nothing matches that. Try another category or ask Kaido AI.</p>}
    </Screen>
  );
}
