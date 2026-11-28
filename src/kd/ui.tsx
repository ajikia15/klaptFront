import type { ReactNode } from "react";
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

// Design board C2: the laptop on a soft grey panel, then only its name, price and condition.
export function ProductCard({ l, imgH = "h-[128px] md:h-[160px]" }: { l: LaptopT; imgH?: string }) {
  return (
    <Link
      to="/laptop/$laptopId"
      params={{ laptopId: String(l.id) }}
      className="group block rounded-[24px] bg-white p-1.5 pb-3 transition hover:-translate-y-0.5"
    >
      <div className={`grid place-items-center overflow-hidden rounded-[19px] bg-[#f4f4f5] ${imgH}`}>
        {l.images[0] ? (
          <img src={l.images[0]} alt={l.title} className="max-h-[82%] w-[82%] object-contain transition group-hover:scale-[1.03]" />
        ) : (
          <span className="text-xs text-mute">No photo yet</span>
        )}
      </div>
      <div className="px-2 pt-2.5">
        <div className="truncate text-[15px] font-semibold tracking-tight">{l.title}</div>
        <div className="mt-0.5 text-base font-bold tracking-tight tabular-nums">{money(l.price)}</div>
        <div className="mt-1 flex items-center gap-1.5 text-[12.5px] text-[#6b6b70]">
          <span className={`size-1.5 shrink-0 rounded-full ${condDot(l)}`} />
          {CONDITIONS.find((c) => c.key === l.condition)?.t ?? cap(l.condition)}
        </div>
      </div>
    </Link>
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

function Footer({ bar }: { bar: boolean }) {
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
