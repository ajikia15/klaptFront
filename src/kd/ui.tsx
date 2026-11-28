import type { ReactNode } from "react";
import { Link, type LinkProps } from "@tanstack/react-router";
import { Heart } from "lucide-react";
import type { LaptopT } from "@/interfaces/laptopT";
import { useAuth } from "@/context/AuthContext";
import { useToasts } from "@/assets/Toasts";
import { useAddToFavorites, useFavoriteStatus, useRemoveFromFavorites } from "@/hooks/useFavorites";
import { SHOP, waLink } from "./content";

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

export function ProductCard({ l, imgH = "h-[112px]" }: { l: LaptopT; imgH?: string }) {
  const badge = badgeOf(l);
  return (
    <Link
      to="/laptop/$laptopId"
      params={{ laptopId: String(l.id) }}
      className="group relative block overflow-hidden rounded-[26px] bg-white transition hover:-translate-y-0.5"
    >
      <div className={`relative grid place-items-center bg-gradient-to-b from-[#fdfdfd] to-[#ececee] ${imgH}`}>
        {l.images[0] ? (
          <img src={l.images[0]} alt={l.title} className="absolute inset-0 m-auto size-[78%] object-contain transition group-hover:scale-[1.03]" />
        ) : (
          <span className="text-xs text-mute">No photo yet</span>
        )}
        {badge && <Pill className="absolute top-3 left-3 bg-[#ececee]">{badge}</Pill>}
        <HeartToggle id={l.id} className="absolute top-2.5 right-2.5" />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-0.5 px-3.5 pt-2.5 pb-3">
        <div className="col-span-2 truncate text-[15px] font-semibold tracking-tight">{l.title}</div>
        <div className="truncate text-[11px] text-mute">{specLine(l)}</div>
        <div className="row-span-2 text-[17px] font-bold tracking-tight tabular-nums">{money(l.price)}</div>
        <Meta l={l} />
      </div>
    </Link>
  );
}

export const Screen = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <>
    <div className={`mx-auto w-full max-w-[1100px] pb-16 ${className}`}>{children}</div>
    <Footer />
  </>
);

const FOOT: [string, [string, LinkProps][]][] = [
  ["Shop", [["All laptops", { to: "/search" }], ["Gaming laptops", { to: "/search", search: { tag: "gaming" } }], ["Ask the assistant", { to: "/ask" }]]],
  ["How it works", [["How we test", { to: "/how-we-test" }], ["How buying works", { to: "/how-to-buy" }], ["Questions", { to: "/faq" }]]],
  ["About", [["About us", { to: "/about" }]]],
];

function Footer() {
  const wa = waLink();
  return (
    <footer className="mx-auto grid w-full max-w-[1100px] gap-6 border-t border-line px-5 py-10 text-[15px] sm:grid-cols-4">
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
