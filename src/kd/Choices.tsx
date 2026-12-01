// The consultation cards (specs/generated/consult-branches.md): one card, one option set per branch. The model asks with a
// marker ([ask:games]); a tap sends the option's sentence as the shopper's answer, so the model and the log read it like
// anything typed or said, and sets what it means in the brief (brief.ts) for "Why it fits you".
import { useState } from "react";
import {
  Activity, Armchair, Backpack, BadgeCheck, BatteryLow, Box, Boxes, Camera, Car, Check, CircleSlash, Clapperboard, Code, Crosshair, Film,
  Feather, FileText, Focus, Gamepad2, Gauge, Gift, Globe, HardDrive, Hourglass, Laptop, Maximize2, Monitor, Music, NotebookPen, Palette, PenTool,
  Radio, Ruler, Scale, School, Sheet, ShieldCheck, Shuffle, Smartphone, Snail, Sparkles, Sun, Swords, Tag, TrendingUp, Trophy, Tv, Video, Weight, Zap,
  type LucideIcon,
} from "lucide-react";
import type { Brief } from "./brief";

// photo: a real laptop from the shop and its screen size, drawn at its true size next to the others (the size card).
type Option = { Icon: LucideIcon; icon?: number; label: string; sub?: string; say: string; set?: Partial<Brief>; photo?: { img: string; inch: number } };
export type Choices = {
  layout: "rows" | "grid" | "photos"; // rows: up to 5, one per line; grid: two columns for longer lists; photos: three real laptops side by side
  multi?: { max: number; lead: string }; // pick up to `max`, then Done sends `lead` + the picks ("What bothers me: it's slow and …")
  options: Option[];
  exit: { label: string; say: string; set?: Partial<Brief> }; // "Not sure": the middle answer, never asked again
  extra?: { label: string; sub?: string; Icon?: LucideIcon; say: string; set: Partial<Brief> }; // an add-on switch ("And some games after class")
};
const list = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : xs[0]);

export const CHOICES: Record<string, Choices> = {
  games: {
    layout: "rows",
    options: [
      { Icon: Crosshair, label: "Valorant, CS2, Fortnite", sub: "Also LoL, Dota 2, Minecraft, Roblox, EA FC", say: "I play games like Valorant, CS2 and Fortnite.", set: { games: "light" } },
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
    layout: "rows",
    multi: { max: 2, lead: "What bothers me:" },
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
  // For someone who doesn't know specs ("Help me decide"): what it will do, in everyday words, up to three (owner, 2026-12-01).
  week: {
    layout: "grid",
    multi: { max: 3, lead: "In a normal week:" },
    options: [
      { Icon: Globe, label: "Browsing and YouTube", sub: "Shopping, news, social", say: "browsing and YouTube", set: { field: "office" } },
      { Icon: Tv, label: "Films and series", sub: "Netflix, a big screen", say: "films and series", set: { field: "office" } },
      { Icon: Video, label: "Video calls", sub: "Zoom, Teams, Meet", say: "video calls", set: { field: "office" } },
      { Icon: FileText, label: "School or office work", sub: "Word, Excel, slides", say: "school or office work", set: { field: "office" } },
      { Icon: Gamepad2, label: "Games", sub: "Any, even now and then", say: "some games", set: { also: "game" } },
      { Icon: Camera, label: "Photos and videos", sub: "Editing, not just watching", say: "editing photos and videos", set: { field: "video" } },
      { Icon: Code, label: "Learning to code", sub: "Or a programming job", say: "learning to code", set: { field: "code" } },
    ],
    exit: { label: "I'm not sure", say: "I'm not sure what I'll do with it." },
  },
  // A parent or relative: they know the game's name, not what it needs (owner, 2026-12-01). Roblox and Minecraft run on any laptop.
  kid: {
    layout: "rows",
    options: [
      { Icon: Boxes, label: "Roblox or Minecraft", sub: "Also Fortnite, Among Us, Stumble Guys", say: "They play Roblox and Minecraft.", set: { games: "kids" } },
      { Icon: Trophy, label: "EA FC, GTA or Call of Duty", sub: "The bigger games teenagers play", say: "They play EA FC, GTA or Call of Duty.", set: { games: "mid" } },
      { Icon: FileText, label: "No games, just school", sub: "Homework, lessons online, YouTube", say: "No games, just school.", set: { field: "office" } },
    ],
    extra: { label: "They'll carry it to school", sub: "Lighter, and a smaller screen", Icon: Backpack, say: " They'll carry it to school.", set: { carry: "daily" } },
    exit: { label: "I don't know what they play", say: "I don't know what they play.", set: { games: "kids" } },
  },
  // What matters most, when the use doesn't decide the laptop (browsing, office, school without games).
  priority: {
    layout: "grid",
    options: [
      { Icon: Tag, label: "Spend as little as I can", sub: "The cheapest that does the job", say: "Spend as little as I can.", set: { priority: "price" } },
      { Icon: ShieldCheck, label: "Last for years", sub: "A bit more now, fine for longer", say: "It should last for years.", set: { priority: "years" } },
      { Icon: Feather, label: "Easy to carry", sub: "Light, fits in a backpack", say: "Easy to carry.", set: { carry: "daily" } },
      { Icon: Zap, label: "Never slow", sub: "Many tabs and apps at once", say: "It should never feel slow.", set: { priority: "fast" } },
    ],
    exit: { label: "A good balance", say: "A good balance of everything." },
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
  if (c.multi) return Object.assign({}, ...c.options.filter((x) => t.includes(x.say.toLowerCase())).map((x) => x.set ?? {}));
  return { ...(o?.set ?? {}), ...extra };
}

// A neutral square mark for the option's icon (the list card's rows; colour tiles stay with the uses).
const Mark = ({ Icon, size = 19 }: { Icon: LucideIcon; size?: number }) => (
  <span className="grid size-9 shrink-0 place-items-center rounded-[calc(36px*0.26)] bg-chip">
    <Icon size={size} strokeWidth={1.7} />
  </span>
);

export function ChoiceCard({ set, onPick }: { set: Choices; onPick: (say: string, brief: Partial<Brief>) => void }) {
  const [on, setOn] = useState<Option[]>([]); // multi: what's picked, `multi.max` at most
  const toggle = (o: Option) => setOn((p) => (p.includes(o) ? p.filter((x) => x !== o) : [...p, o].slice(-set.multi!.max)));
  const [extra, setExtra] = useState(false);
  const pick = (o: { say: string; set?: Partial<Brief> }) =>
    extra && set.extra ? onPick(o.say + set.extra.say, { ...o.set, ...set.extra.set }) : onPick(o.say, o.set ?? {});
  const row = "kd-row";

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
          {set.options.map((o, i) => (
            <button
              key={o.label}
              type="button"
              aria-pressed={set.multi ? on.includes(o) : undefined}
              onClick={() => (set.multi ? toggle(o) : pick(o))}
              // An odd last tile takes the whole row.
              className={`relative flex flex-col items-start gap-2 rounded-[22px] p-3 text-left ${on.includes(o) ? "bg-[color-mix(in_srgb,var(--color-acc)_6%,#fff)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--color-acc)_25%,transparent)]" : "bg-white"} ${i === set.options.length - 1 && i % 2 === 0 ? "col-span-2" : ""}`}
            >
              <Mark Icon={o.Icon} size={o.icon} />
              {on.includes(o) && (
                <span className="absolute top-3 right-3 grid size-[22px] place-items-center rounded-full bg-ink text-white">
                  <Check size={13} strokeWidth={2.6} />
                </span>
              )}
              <span>
                <b className="block text-[15px] leading-tight font-medium">{o.label}</b>
                {o.sub && <span className="mt-0.5 block text-[13px] leading-snug text-[#6b6b70]">{o.sub}</span>}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className="kd-list">
        {set.options.map((o) => {
          const picked = on.includes(o);
          return (
            <button
              key={o.label}
              type="button"
              aria-pressed={set.multi ? picked : undefined}
              onClick={() => (set.multi ? toggle(o) : pick(o))}
              className={row}
            >
              <Mark Icon={o.Icon} size={o.icon} />
              <span className="min-w-0 flex-1">
                <b className="block text-[16px] leading-tight font-medium">{o.label}</b>
                {o.sub && <span className="mt-0.5 block text-[13px] text-[#6b6b70]">{o.sub}</span>}
              </span>
              {picked && <Check size={18} strokeWidth={2.2} />}
            </button>
          );
        })}
        {/* ponytail: the add-on switch sits in the rows card; only a rows question (uni) has one today. */}
        {set.extra && (
        <button type="button" role="switch" aria-checked={extra} onClick={() => setExtra((x) => !x)} className={`${row} justify-between`}>
          <span className="flex items-center gap-3">
            <Mark Icon={set.extra.Icon ?? Gamepad2} />
            <span>
              <b className="block text-[16px] leading-tight font-medium">{set.extra.label}</b>
              {set.extra.sub && <span className="mt-0.5 block text-[13px] text-[#6b6b70]">{set.extra.sub}</span>}
            </span>
          </span>
          <span className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${extra ? "bg-ink" : "bg-[#d9d9dc]"}`}>
            <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-[left] ${extra ? "left-[18px]" : "left-0.5"}`} />
          </span>
        </button>
        )}
        </div>
      )}
      <div className="flex items-center justify-center gap-2 pt-1">
        {set.multi && (
          <button
            type="button"
            disabled={!on.length}
            // In the options' order, so the stronger need's brief wins (coding over browsing).
            onClick={() => {
              const picked = set.options.filter((o) => on.includes(o));
              onPick(`${set.multi!.lead} ${list(picked.map((o) => o.say))}.`, Object.assign({}, ...picked.map((o) => o.set ?? {})));
            }}
            className="kd-btn disabled:opacity-40"
          >
            {on.length ? `Done, ${on.length} picked` : "Done"}
          </button>
        )}
        <button type="button" onClick={() => onPick(set.exit.say, set.exit.set ?? {})} className="h-11 rounded-full px-4 text-[15px] font-medium text-[#55555a] underline-offset-4 hover:underline">
          {set.exit.label}
        </button>
      </div>
    </div>
  );
}
