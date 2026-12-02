import { useRef } from "react";
import { Link } from "@tanstack/react-router";
import { REVIEWS } from "./content";
import { useAllLaptops } from "./data";
import { Icon, money } from "./ui";

// Back Market's review strip: the buyer's photo with a name tag, their words over a dark fade, stars, and the laptop they bought.
// Not on any page yet; it renders nothing until REVIEWS has real entries.
export default function Reviews() {
  const track = useRef<HTMLDivElement>(null);
  const { data: laptops = [] } = useAllLaptops();
  const cards = REVIEWS.flatMap((r) => {
    const l = laptops.find((x) => x.id === r.laptopId);
    return l ? [{ r, l }] : [];
  });
  if (!cards.length) return null;

  const scroll = (dir: 1 | -1) =>
    track.current?.scrollBy({ left: dir * 308, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });

  return (
    <section aria-labelledby="reviews-h" className="grid gap-4">
      <div className="flex items-end justify-between gap-4 px-5">
        <h2 id="reviews-h" className="font-display text-[26px] leading-tight font-bold tracking-[-0.02em]">
          Reviews from people who bought
        </h2>
        <div className="flex gap-2.5">
          <button type="button" aria-label="Previous reviews" onClick={() => scroll(-1)} className="kd-btn-white !size-[46px] !px-0">
            <Icon name="chevron_left" className="!text-2xl" />
          </button>
          <button type="button" aria-label="Next reviews" onClick={() => scroll(1)} className="kd-btn !size-[46px] !px-0">
            <Icon name="chevron_right" className="!text-2xl" />
          </button>
        </div>
      </div>
      <div ref={track} className="flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {cards.map(({ r, l }) => (
          <article key={`${r.name}-${r.laptopId}`} className="flex w-[292px] shrink-0 snap-start flex-col overflow-hidden rounded-[20px] bg-white">
            <div className="relative h-[390px] bg-[#222]">
              <img src={r.photo} alt="" className="size-full object-cover" />
              <span className="absolute top-4 left-4 rounded bg-white px-2 py-0.5 text-sm font-medium">{r.name}</span>
              <div className="absolute inset-x-0 bottom-0 grid gap-3 bg-gradient-to-b from-[rgb(16_18_24/0)] to-[rgb(16_18_24/.88)] to-[42%] px-5 pt-[90px] pb-[18px] text-white">
                <q className="line-clamp-4 text-[15px] leading-normal [quotes:none]">{r.quote}</q>
                <span className="flex items-center gap-0.5 text-[13px]" aria-label={`${r.rating} out of 5`}>
                  {Array.from({ length: 5 }, (_, i) => (
                    <Icon key={i} name="star" className={`!text-base ${i < r.rating ? "" : "opacity-30"}`} />
                  ))}
                  &nbsp;{r.rating}/5
                </span>
              </div>
            </div>
            <Link to="/laptop/$laptopId" params={{ laptopId: String(l.id) }} className="mt-auto grid grid-cols-[64px_minmax(0,1fr)] items-center gap-3 px-4 py-3.5">
              {l.images[0] ? <img src={l.images[0]} alt="" className="h-[46px] w-16 object-contain" /> : <span />}
              <span>
                <b className="block text-sm leading-tight font-semibold">{l.title}</b>
                <span className="font-display text-sm font-bold tabular-nums">{money(l.price)}</span>
              </span>
            </Link>
          </article>
        ))}
      </div>
    </section>
  );
}
