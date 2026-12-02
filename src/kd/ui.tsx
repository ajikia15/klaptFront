import type { CSSProperties, ReactNode } from "react";
import { Link, type LinkProps } from "@tanstack/react-router";
import { Heart } from "lucide-react";
import type { LaptopT } from "@/interfaces/laptopT";
import { useAuth } from "@/context/AuthContext";
import { useToasts } from "@/assets/Toasts";
import { useAddToFavorites, useFavoriteStatus, useRemoveFromFavorites } from "@/hooks/useFavorites";
import { CONDITIONS, SHOP, waLink } from "./content";

// The round white control of the reference (back, cart, close, filters).
const circ = "grid size-[50px] shrink-0 place-items-center rounded-full bg-white text-ink transition active:scale-95";
export const Circle = ({ label, onClick, children }: { label: string; onClick?: () => void; children: ReactNode }) => (
  <button type="button" aria-label={label} onClick={onClick} className={circ}>
    {children}
  </button>
);
export const CircleLink = ({ label, children, ...to }: { label: string; children: ReactNode } & LinkProps) => (
  <Link aria-label={label} className={circ} {...to}>
    {children}
  </Link>
);

export const Pill = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <span className={`inline-flex h-[26px] items-center gap-1.5 rounded-full bg-chip px-2.5 text-xs font-medium whitespace-nowrap text-neutral-700 ${className}`}>
    {children}
  </span>
);

export const money = (n: number) => `${n.toLocaleString("en-US")} ₾`;
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replace(/-/g, " ");
// "Ryzen 9 7940HS · RTX 4060 · 14.0"" from the listing's own fields.
export const specLine = (l: LaptopT) => [l.processorModel, l.gpuModel, l.screenSize].filter(Boolean).join(" · ");
export const condDot = (l: LaptopT) => (l.condition === "new" ? "bg-ok" : l.condition === "damaged" ? "bg-red-500" : "bg-star");
export const badgeOf = (l: LaptopT) => (l.isCertified ? "Verified" : l.tag?.[0] ? cap(l.tag[0]) : null);

export function Meta({ l }: { l: LaptopT }) {
  return (
    <span className="flex items-center gap-1.5 text-[11.5px] text-mute">
      <span className={`size-[7px] shrink-0 rounded-full ${condDot(l)}`} />
      {cap(l.condition)} · {l.year}
    </span>
  );
}

// Favorites need an account; a guest gets the existing "log in" toast.
export function HeartToggle({ id, className = "" }: { id: number; className?: string }) {
  const { isAuthenticated } = useAuth();
  const { unauthorizedToast } = useToasts();
  const { data: on } = useFavoriteStatus(isAuthenticated ? id : 0);
  const add = useAddToFavorites();
  const remove = useRemoveFromFavorites();
  return (
    <button
      type="button"
      aria-label={on ? "Remove from saved" : "Save"}
      aria-pressed={!!on}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!isAuthenticated) return unauthorizedToast();
        (on ? remove : add).mutate(id);
      }}
      className={`grid size-8 place-items-center text-ink ${className}`}
    >
      <Heart size={22} strokeWidth={1.7} fill={on ? "currentColor" : "none"} />
    </button>
  );
}

// Glossy icon tile (index.css .kd-tile). `c` is its colour class, `icon` a Material Symbols name loaded in __root.
export const Tile = ({ c, icon, size = 56, className = "" }: { c: string; icon: string; size?: number; className?: string }) => (
  <span aria-hidden className={`kd-tile ${c} ${className}`} style={{ "--s": `${size}px` } as CSSProperties}>
    <span className="ms">{icon}</span>
  </span>
);
export const Icon = ({ name, className = "" }: { name: string; className?: string }) => (
  <span aria-hidden className={`ms ${className}`}>
    {name}
  </span>
);

// Back Market's card, adapted: photo on white, optional ticket, name, one grey spec line (condition first, no dot or badge:
// PRODUCT.md), the price always green, and our saving when another Georgian shop charges more. No hover effect.
// The name is the stretched link over the whole card; "Ask" sits above it, so no link is nested in another.
export const condLabel = (l: LaptopT) => CONDITIONS.find((c) => c.key === l.condition)?.t ?? cap(l.condition);
export const cheaperBy = (l: LaptopT) => (l.competitorPrice && l.competitorShop && l.competitorPrice > l.price ? l.competitorPrice - l.price : 0);

export function ProductCard({ l }: { l: LaptopT }) {
  const spec = [condLabel(l), l.gpuModel, l.ram, l.processorModel].filter(Boolean).join(" · ");
  const save = cheaperBy(l);
  return (
    <div className="relative flex h-full flex-col items-start gap-1.5 rounded-[20px] bg-white p-3.5 md:p-4">
      <div className="mb-1 grid h-[110px] w-full place-items-center md:h-[128px]">
        {l.images[0] ? (
          <img src={l.images[0]} alt="" className="max-h-[104px] max-w-[88%] object-contain md:max-h-[120px]" />
        ) : (
          <span className="text-xs text-mute">No photo yet</span>
        )}
      </div>
      {save > 0 ? (
        <span className="kd-ticket">
          <Icon name="arrow_downward" />
          Cheaper than {l.competitorShop}
        </span>
      ) : l.onlyInGeorgia ? (
        <span className="kd-ticket only">
          <Icon name="location_on" />
          Only here in Georgia
        </span>
      ) : null}
      <Link
        to="/laptop/$laptopId"
        params={{ laptopId: String(l.id) }}
        className="line-clamp-2 font-display text-[15.5px] leading-tight font-bold tracking-[-0.01em] after:absolute after:inset-0 after:rounded-[20px] after:content-[''] md:text-[16.5px]"
      >
        {l.title}
      </Link>
      <div className="line-clamp-3 text-[13px] leading-snug text-mute md:text-[13.5px]">{spec}</div>
      <div className="mt-auto grid w-full grid-cols-[minmax(0,1fr)_auto] items-end gap-2 pt-1.5">
        <div className="grid gap-1">
          <div className="font-display text-[22px] leading-none font-extrabold tracking-[-0.02em] text-[#0f8a4f] tabular-nums md:text-[24px]">
            {l.price.toLocaleString("en-US")}
            <small className="ml-0.5 text-[14px] font-bold md:text-[15px]">₾</small>
          </div>
          {save > 0 && (
            <>
              <div className="text-[13.5px] font-semibold text-[#0f8a4f]">Save {money(save)}</div>
              <div className="flex items-center gap-1 text-[12.5px] text-mute">
                <span className="truncate">
                  {l.competitorShop}: {money(l.competitorPrice!)}
                </span>
                <Icon name="info" className="shrink-0 text-[15px]" />
              </div>
            </>
          )}
        </div>
        <Link to="/ask" search={{ l: l.id }} className="kd-btn-white relative z-10 !h-9 !gap-1 !px-3 !text-[13.5px]">
          <Icon name="chat" className="!text-[17px]" />
          Ask
        </Link>
      </div>
    </div>
  );
}

// bar: the page has a fixed bar at the bottom on phones, so the footer leaves room for it.
export const Screen = ({ children, className = "", bar = false }: { children: ReactNode; className?: string; bar?: boolean }) => (
  <>
    <div className={`mx-auto w-full max-w-[1100px] pb-16 ${className}`}>{children}</div>
    <Footer bar={bar} />
  </>
);

const FOOT: [string, [string, LinkProps][]][] = [
  ["Shop", [["All laptops", { to: "/search" }], ["Gaming laptops", { to: "/search", search: { tag: "gaming" } }], ["Ask the assistant", { to: "/ask" }]]],
  ["How it works", [["How we test", { to: "/how-we-test" }], ["How buying works", { to: "/how-to-buy" }], ["Questions", { to: "/faq" }]]],
  ["About", [["About us", { to: "/about" }]]],
];

export function Footer({ bar }: { bar: boolean }) {
  const wa = waLink();
  return (
    <footer className={`mx-auto grid w-full max-w-[1100px] gap-6 border-t border-line px-5 py-10 text-[15px] sm:grid-cols-4 ${bar ? "max-md:pb-32" : ""}`}>
      <div className="font-semibold">{SHOP.name}</div>
      {FOOT.map(([group, links]) => (
        <div key={group}>
          <div className="font-semibold">{group}</div>
          <ul className="mt-2 grid gap-1.5 text-[#55555a]">
            {links.map(([label, to]) => (
              <li key={label}>
                <Link {...to}>{label}</Link>
              </li>
            ))}
            {group === "About" && wa && (
              <li>
                <a href={wa} target="_blank" rel="noreferrer">
                  WhatsApp
                </a>
              </li>
            )}
          </ul>
        </div>
      ))}
    </footer>
  );
}
