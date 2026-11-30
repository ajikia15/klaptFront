// The consultation cards (specs/generated/consult-branches.md): one card, one option set per branch. The model asks with a
// marker ([ask:games]); a tap sends the option's sentence as the shopper's answer, so the model and the log read it like
// anything typed or said, and sets what it means in the brief (brief.ts) for "Why it fits you".
import { useState } from "react";
import {
  Activity, Armchair, Backpack, BadgeCheck, BatteryLow, Box, Boxes, Camera, Car, Check, CircleSlash, Clapperboard, Code, Crosshair, Film,
  Focus, Gamepad2, Gauge, Gift, HardDrive, Hourglass, Laptop, Maximize2, Monitor, Music, NotebookPen, Palette, PenTool, Radio, Ruler, Scale,
  School, Sheet, Shuffle, Smartphone, Snail, Sparkles, Sun, Swords, Tag, TrendingUp, Weight, type LucideIcon,
} from "lucide-react";
import type { Brief } from "./brief";

// photo: a real laptop from the shop and its screen size, drawn at its true size next to the others (the size card).
type Option = { Icon: LucideIcon; icon?: number; label: string; sub?: string; say: string; set?: Partial<Brief>; photo?: { img: string; inch: number } };
export type Choices = {
  layout: "rows" | "grid" | "multi" | "photos"; // rows: up to 5, one per line; grid: two columns for longer lists; multi: up to two, then Done; photos: three real laptops side by side
  options: Option[];
  exit: { label: string; say: string; set?: Partial<Brief> }; // "Not sure": the middle answer, never asked again
  extra?: { label: string; say: string; set: Partial<Brief> }; // an add-on switch ("And some games after class")
};

export const CHOICES: Record<string, Choices> = {
  games: {
    layout: "rows",
    options: [
      { Icon: Crosshair, label: "Valorant, CS2, Fortnite", sub: "Also LoL, Dota 2, Minecraft, EA FC", say: "I play games like Valorant, CS2 and Fortnite.", set: { games: "light" } },
      { Icon: Car, label: "GTA V, Warzone, Apex", sub: "Also PUBG, Rust, Genshin Impact", say: "I play games like GTA V, Warzone and Apex.", set: { games: "mid" } },
      { Icon: Swords, label: "Cyberpunk, Elden Ring, the big new ones", sub: "Also Baldur's Gate 3, Hogwarts Legacy", say: "I want to play big new games like Cyberpunk and Elden Ring.", set: { games: "heavy" } },
    ],
    exit: { label: "A bit of everything", say: "A bit of everything.", set: { games: "mid" } },
  },
  work: {
    layout: "grid",
    options: [
      { Icon: Code, label: "Programming", sub: "VS Code, Python, web", say: "Programming.", set: { field: "code" } },
      { Icon: Boxes, label: "Heavier dev work", sub: "Docker, emulators, AI", say: "Heavier dev work: Docker, emulators, AI models.", set: { field: "code-heavy" } },
      { Icon: Sheet, label: "Office and accounting", sub: "Excel, 1C, RS.ge", say: "Office and accounting.", set: { field: "office" } },
      { Icon: PenTool, label: "Design and photos", sub: "Photoshop, Figma", say: "Design and photos.", set: { field: "design" } },
      { Icon: Clapperboard, label: "Video editing", sub: "Premiere, DaVinci, CapCut", say: "Video editing.", set: { field: "video" } },
      { Icon: Box, label: "3D and CAD", sub: "Blender, AutoCAD, Revit", say: "3D and CAD.", set: { field: "3d" } },
      { Icon: Music, label: "Music", sub: "FL Studio, Ableton", say: "Music production.", set: { field: "music" } },
    ],
    exit: { label: "Not sure", say: "Not sure.", set: { field: "office" } },
  },
  school: {
    layout: "rows",
    options: [
      { Icon: NotebookPen, label: "Notes, essays and slides", say: "Notes, essays, slides and the internet.", set: { field: "office" } },
      { Icon: Code, label: "Computer science", say: "Computer science.", set: { field: "code" } },
      { Icon: Ruler, label: "Engineering or architecture", sub: "AutoCAD, SolidWorks, MATLAB", say: "Engineering or architecture.", set: { field: "3d" } },
      { Icon: Palette, label: "Art, design or film", say: "Art, design or film.", set: { field: "design" } },
    ],
    extra: { label: "And some games after class", say: " And some games after class.", set: { also: "game" } },
    exit: { label: "Not sure yet", say: "Not sure yet.", set: { field: "office" } },
  },
  carry: {
    layout: "rows",
    options: [
      { Icon: Backpack, label: "Every day, in a backpack", say: "I'll carry it every day.", set: { carry: "daily" } },
      { Icon: Shuffle, label: "Now and then", sub: "Between home and work or uni", say: "Now and then, between home and work.", set: { carry: "some" } },
      { Icon: Monitor, label: "It stays on my desk", say: "It stays on my desk.", set: { carry: "desk" } },
    ],
    exit: { label: "Not sure", say: "Not sure.", set: { carry: "some" } },
  },
  who: {
    layout: "rows",
    options: [
      { Icon: School, label: "My child, for school", say: "It's for my child, for school.", set: { who: "child", use: "school" } },
      { Icon: Gamepad2, label: "My teenager, who plays games", say: "It's for my teenager, who plays games.", set: { who: "teen", use: "game" } },
      { Icon: Armchair, label: "A parent or grandparent", sub: "Simple everyday use", say: "It's for a parent, for simple everyday use.", set: { who: "senior", field: "office" } },
      { Icon: Gift, label: "A gift", say: "It's a gift.", set: { who: "gift" } },
    ],
    exit: { label: "It's for me", say: "It's for me.", set: { who: "me" } },
  },
  creative: {
    layout: "rows",
    options: [
      { Icon: Camera, label: "Photos", sub: "Lightroom, Photoshop", say: "Photos.", set: { field: "photo" } },
      { Icon: Smartphone, label: "Videos for social or YouTube", sub: "CapCut, Premiere", say: "Videos for social media or YouTube.", set: { field: "video" } },
      { Icon: Film, label: "Longer or 4K video", say: "Longer or 4K video, big projects.", set: { field: "video-heavy" } },
      { Icon: PenTool, label: "Design and illustration", sub: "Illustrator, Figma", say: "Design and illustration.", set: { field: "design" } },
      { Icon: Radio, label: "Streaming my games", say: "Streaming and recording my games.", set: { field: "stream", games: "mid" } },
    ],
    exit: { label: "Not sure", say: "Not sure.", set: { field: "video" } },
  },
  now: {
    layout: "multi",
    options: [
      { Icon: Snail, label: "It's slow", say: "it's slow" },
      { Icon: BatteryLow, label: "The battery dies fast", say: "the battery dies fast", set: { carry: "daily" } },
      { Icon: Weight, label: "It's too heavy", say: "it's too heavy", set: { carry: "daily" } },
      { Icon: Maximize2, label: "The screen is small", say: "the screen is small", set: { size: "big" } },
      { Icon: HardDrive, label: "I run out of space", say: "I run out of space" },
      { Icon: CircleSlash, label: "It can't run my games or programs", say: "it can't run my games or programs" },
      { Icon: Hourglass, label: "Nothing, it's just old", say: "nothing, it's just old" },
    ],
    exit: { label: "I don't have one", say: "I don't have a laptop now." },
  },
  condition: {
    layout: "rows",
    options: [
      { Icon: Sparkles, label: "Only new", say: "Only new.", set: { condition: "new" } },
      { Icon: BadgeCheck, label: "Like-new is fine", say: "Like-new is fine.", set: { condition: "like-new" } },
      { Icon: Tag, label: "Used is fine if it costs less", say: "Used is fine if it costs less.", set: { condition: "used" } },
    ],
    exit: { label: "What do they mean?", say: "What do new, like-new and used mean?" },
  },
  // The screen, in three: size (any shopper), smoothness (gamers), picture (when they bring it up). Size shows real laptops
  // at their true relative size (owner's pick S3, 2026-11-30): people know what a laptop looks like, not what 15.6 inches is.
  size: {
    layout: "photos",
    options: [
      { Icon: Laptop, label: "Small", sub: "13 to 14 inch", say: "A small screen, 13 to 14 inch.", set: { size: "small" }, photo: { img: "/laptops/zephyrus-g14.webp", inch: 14 } },
      { Icon: Laptop, label: "Standard", sub: "15.6 inch", say: "A standard 15.6 inch screen.", set: { size: "standard" }, photo: { img: "/laptops/nitro-5.webp", inch: 15.6 } },
      { Icon: Laptop, label: "Big", sub: "16 inch", say: "A big 16 inch screen.", set: { size: "big" }, photo: { img: "/laptops/predator-helios-16.webp", inch: 16 } },
    ],
    exit: { label: "No preference", say: "No preference on size." },
  },
  refresh: {
    layout: "rows",
    options: [
      { Icon: Gauge, label: "As smooth as it gets", sub: "240 Hz and up, for competitive shooters", say: "As smooth as it gets, I play competitive shooters.", set: { refresh: "fast" } },
      { Icon: Activity, label: "Smooth is plenty", sub: "144 to 165 Hz, for most games", say: "Smooth is plenty.", set: { refresh: "smooth" } },
    ],
    exit: { label: "Doesn't matter", say: "The screen speed doesn't matter to me." },
  },
  picture: {
    layout: "rows",
    options: [
      { Icon: Sun, label: "Rich colours", sub: "OLED or Mini-LED", say: "Rich colours, OLED or Mini-LED.", set: { picture: "rich" } },
      { Icon: Focus, label: "A sharper picture", sub: "2K", say: "A sharper picture.", set: { picture: "sharp" } },
    ],
    exit: { label: "A normal screen is fine", say: "A normal screen is fine." },
  },
  stretch: {
    layout: "rows",
    options: [
      { Icon: TrendingUp, label: "Show me a bit higher", sub: "A little over my budget", say: "Show me a bit higher." },
      { Icon: Scale, label: "The best at my budget", sub: "Lighter on games", say: "Show the best at my budget." },
    ],
    exit: { label: "I'll think about it", say: "I'll think about it." },
  },
};

// A marker in the model's answer: the card it asks for (use and budget are the older cards in AskCards).
export const askOf = (s: string) => s.match(/\[ask:(\w+)\]/)?.[1];
export const isCard = (k?: string): k is string => !!k && (k === "use" || k === "budget" || k in CHOICES);

// What an answer to a card means, whether it was tapped or typed the same way.
export function answerOf(key: string, text: string): Partial<Brief> {
  const c = CHOICES[key];
  if (!c) return {};
  const t = text.trim().toLowerCase();
  const hit = (say: string) => t.startsWith(say.trim().toLowerCase().replace(/\.$/, ""));
  const o = [...c.options, c.exit].find((x) => hit(x.say));
  const extra = c.extra && t.includes(c.extra.say.trim().toLowerCase().replace(/\.$/, "")) ? c.extra.set : {};
  if (c.layout === "multi") return Object.assign({}, ...c.options.filter((x) => t.includes(x.say.toLowerCase())).map((x) => x.set ?? {}));
  return { ...(o?.set ?? {}), ...extra };
}

const Mark = ({ Icon, size = 19 }: { Icon: LucideIcon; size?: number }) => (
  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-chip">
    <Icon size={size} strokeWidth={1.7} />
  </span>
);

export function ChoiceCard({ set, onPick }: { set: Choices; onPick: (say: string, brief: Partial<Brief>) => void }) {
  const [on, setOn] = useState<Option[]>([]); // multi: what's picked, two at most
  const [extra, setExtra] = useState(false);
  const pick = (o: { say: string; set?: Partial<Brief> }) =>
    extra && set.extra ? onPick(o.say + set.extra.say, { ...o.set, ...set.extra.set }) : onPick(o.say, o.set ?? {});
  const row = "flex w-full items-center gap-3 rounded-[22px] bg-white py-2 pr-4 pl-2 text-left transition active:scale-[.98]";

  return (
    <div className="grid gap-2">
      {set.layout === "photos" ? (
        <div className="grid grid-cols-3 gap-2">
          {set.options.map((o) => (
            <button key={o.label} type="button" onClick={() => pick(o)} className="flex flex-col items-center gap-2 rounded-[22px] bg-white px-2 pt-4 pb-3 transition active:scale-[.97]">
              <div className="flex h-[78px] w-full items-end justify-center">
                {o.photo && <img src={o.photo.img} alt="" className="object-contain" style={{ width: `${(o.photo.inch / 16) * 100}%` }} />}
              </div>
              <b className="text-[15px] font-medium">{o.label}</b>
              {o.sub && <span className="-mt-1.5 text-[13px] text-[#6b6b70]">{o.sub}</span>}
            </button>
          ))}
        </div>
      ) : set.layout === "grid" ? (
        <div className="grid grid-cols-2 gap-2">
          {set.options.map((o) => (
            <button key={o.label} type="button" onClick={() => pick(o)} className="flex flex-col items-start gap-2 rounded-[22px] bg-white p-3 text-left transition active:scale-[.97]">
              <Mark Icon={o.Icon} size={o.icon} />
              <span>
                <b className="block text-[15px] leading-tight font-medium">{o.label}</b>
                {o.sub && <span className="mt-0.5 block text-[13px] leading-snug text-[#6b6b70]">{o.sub}</span>}
              </span>
            </button>
          ))}
        </div>
      ) : (
        set.options.map((o) => {
          const picked = on.includes(o);
          return (
            <button
              key={o.label}
              type="button"
              aria-pressed={set.layout === "multi" ? picked : undefined}
              onClick={() => (set.layout === "multi" ? setOn((p) => (picked ? p.filter((x) => x !== o) : [...p, o].slice(-2))) : pick(o))}
              className={`${row} ${picked ? "shadow-[inset_0_0_0_2px_#111]" : ""}`}
            >
              <Mark Icon={o.Icon} size={o.icon} />
              <span className="min-w-0 flex-1">
                <b className="block text-[16px] leading-tight font-medium">{o.label}</b>
                {o.sub && <span className="mt-0.5 block text-[13px] text-[#6b6b70]">{o.sub}</span>}
              </span>
              {picked && <Check size={18} strokeWidth={2.2} />}
            </button>
          );
        })
      )}
      {set.extra && (
        <button type="button" role="switch" aria-checked={extra} onClick={() => setExtra((x) => !x)} className={`${row} justify-between`}>
          <span className="flex items-center gap-3">
            <Mark Icon={Gamepad2} />
            <b className="text-[16px] font-medium">{set.extra.label}</b>
          </span>
          <span className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${extra ? "bg-ink" : "bg-[#d9d9dc]"}`}>
            <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-[left] ${extra ? "left-[18px]" : "left-0.5"}`} />
          </span>
        </button>
      )}
      <div className="flex items-center justify-center gap-2 pt-1">
        {set.layout === "multi" && (
          <button
            type="button"
            disabled={!on.length}
            onClick={() => onPick(`What bothers me: ${on.map((o) => o.say).join(" and ")}.`, Object.assign({}, ...on.map((o) => o.set ?? {})))}
            className="h-11 rounded-full bg-ink px-6 text-[15px] font-medium text-white transition active:scale-95 disabled:opacity-40"
          >
            Done
          </button>
        )}
        <button type="button" onClick={() => onPick(set.exit.say, set.exit.set ?? {})} className="h-11 rounded-full px-4 text-[15px] font-medium text-[#55555a] underline-offset-4 hover:underline">
          {set.exit.label}
        </button>
      </div>
    </div>
  );
}
