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
export const badgeOf = (l: LaptopT) => (l.isCertified ? "Verified" : l.tag?.[0] ? cap(l.tag[0]) : null);

export function Meta({ l }: { l: LaptopT }) {
  return (
    // Condition is plain text, never a colour dot (owner 2026-12-02).
    <span className="text-[11.5px] text-mute">
      {condLabel(l)} · {l.year}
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

// Back Market's card, adapted (I1): photo on white, ticket, a title built from the specs, the condition alone under it
// (no dot or badge: PRODUCT.md), the price always green, the other shop's price, then a full-width Ask. Every slot has a
// fixed height (empty when there's nothing to show), so all cards are the same height and line up. No hover effect.
// The title is the stretched link over the whole card; "Ask" sits above it, so no link is nested in another.
export const condLabel = (l: LaptopT) => CONDITIONS.find((c) => c.key === l.condition)?.t ?? cap(l.condition);
export const cheaperBy = (l: LaptopT) => (l.competitorPrice && l.competitorShop && l.competitorPrice > l.price ? l.competitorPrice - l.price : 0);
// Card title from the listing's fields; the DB title stays short for the assistant. Integrated graphics aren't worth naming.
export const cardTitle = (l: LaptopT) =>
  [l.brand, l.model, l.graphicsType !== "Integrated" && l.gpuModel, l.ram, l.ramType, l.storageCapacity, l.processorModel].filter(Boolean).join(" ");
// Each shop's own favicon (public/shops/); a shop not listed here shows no icon.
const SHOP_ICON: Record<string, string> = {
  Zoommer: "/shops/zoommer.png",
  Alta: "/shops/alta.png",
  "Elit Electronics": "/shops/ee.png",
  Metromart: "/shops/metromart.png",
  Kontakt: "/shops/kontakt.png",
  Megatechnica: "/shops/megatechnica.png",
};

export function ProductCard({ l }: { l: LaptopT }) {
  const save = cheaperBy(l);
  return (
    <div className="relative flex flex-col gap-1.5 self-start rounded-[20px] bg-white p-3.5 md:p-4">
      <div className="mb-1 grid h-[110px] w-full place-items-center md:h-[128px]">
        {l.images[0] ? (
          <img src={l.images[0]} alt="" className="max-h-[104px] max-w-[88%] object-contain md:max-h-[120px]" />
        ) : (
          <span className="text-xs text-mute">No photo yet</span>
        )}
      </div>
      <div className="h-[26px]">
        {save > 0 ? (
          <span className="kd-ticket">
            <Icon name="arrow_downward" />
            Save {money(save)}
          </span>
        ) : l.onlyInGeorgia ? (
          <span className="kd-ticket only">
            <Icon name="location_on" />
            Only here in Georgia
          </span>
        ) : null}
      </div>
      <Link
        to="/laptop/$laptopId"
        params={{ laptopId: String(l.id) }}
        className="line-clamp-2 h-[2.5em] font-display text-[15.5px] leading-[1.25] font-bold tracking-[-0.01em] after:absolute after:inset-0 after:rounded-[20px] after:content-[''] md:text-[16.5px]"
      >
        {cardTitle(l)}
      </Link>
      <div className="text-[13px] leading-snug text-mute md:text-[13.5px]">{condLabel(l)}</div>
      <div className="pt-1 font-display text-[22px] leading-none font-extrabold tracking-[-0.02em] text-[#0f8a4f] tabular-nums md:text-[24px]">
        {l.price.toLocaleString("en-US")}
        <small className="ml-0.5 text-[14px] font-bold md:text-[15px]">₾</small>
      </div>
      <div className="flex h-[18px] min-w-0 items-center gap-[5px] text-[13px] text-mute tabular-nums">
        {save > 0 && (
          <>
            {SHOP_ICON[l.competitorShop!] && <img src={SHOP_ICON[l.competitorShop!]} alt="" className="size-3.5 shrink-0" />}
            <span className="truncate">
              {l.competitorShop}: {money(l.competitorPrice!)}
            </span>
          </>
        )}
      </div>
      <div className="pt-2">
        <Link to="/ask" search={{ l: l.id }} className="kd-btn-white relative z-10 !w-full !gap-1.5 !text-[14px] [--h:40px]">
          <Icon name="chat" className="!text-[17px]" />
          Ask about it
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
