import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { toast } from "sonner";
import { ArrowLeft, AudioLines, BadgeHelp, Copy, Gamepad2, Laptop, Plane, Plus, RotateCcw, Send, ShieldCheck, Square, ThumbsDown, ThumbsUp, X, type LucideIcon } from "lucide-react";
import type { LaptopT } from "@/interfaces/laptopT";
import { MAX, useConversation, type ChatCtx, type Msg } from "@/components/chat/useConversation";
import { Circle, money } from "./ui";
import Orb from "./Orb";
import { BudgetCard, Compare, Rec, USES, UseTiles, useLaptop, type Brief } from "./AskCards";

// Shopper sentences, not categories (cold-reader rule). "Help me pick a laptop" starts the guided questions;
// the rest go to the AI as typed.
const PICK = "Help me pick a laptop";
const CHIPS: [LucideIcon, string][][] = [
  [[Laptop, PICK], [Gamepad2, "Gaming under $1,500"]],
  [[Plane, "Light for travel"], [BadgeHelp, "What does like-new mean?"]],
  [[Copy, "Compare two laptops"], [ShieldCheck, "Is used safe?"]],
];
const COMPARE = "Compare these two";

// An answer: [l:ID] codes become linked names and cards; a last line [f:a|b|c] holds the model's follow-ups (also
// hidden while it streams in); a blank line starts a new bubble.
const FOLLOW = /\n*\[f:([^\]]*)\]?\s*$/;
const pills = (s: string) => (s.match(FOLLOW)?.[1] ?? "").split("|").map((p) => p.trim()).filter((p) => p && p.length <= 40);
const body = (s: string) => s.replace(FOLLOW, "");
const bubbles = (s: string) => body(s).split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
const parts = (s: string) => s.split(/\[l:(\d+)\]/);
const ids = (s: string) => [...new Set([...s.matchAll(/\[l:(\d+)\]/g)].map((m) => Number(m[1])))];

// The guided answers, read back from the conversation: the tile tapped after "what for", the "Up to $X" after the budget.
function briefOf(msgs: Msg[]): Brief {
  const b: Brief = {};
  msgs.forEach((m, i) => {
    const next = msgs[i + 1]?.content;
    if (m.ui?.type === "use" && next) b.use = USES.find((u) => u.label === next)?.k;
    if (m.ui?.type === "budget" && next) b.budget = Number(next.replace(/\D/g, "")) || undefined;
  });
  return b;
}

function Name({ id }: { id: number }) {
  const l = useLaptop(id);
  return (
    <Link to="/laptop/$laptopId" params={{ laptopId: String(id) }} className="font-medium underline underline-offset-2">
      {l?.title ?? "this laptop"}
    </Link>
  );
}

export default function AskScreen() {
  const { q, l: lid } = useSearch({ from: "/ask" });
  const navigate = useNavigate({ from: "/ask" });
  const ctx: ChatCtx | undefined = lid ? { type: "laptop", id: lid } : undefined;
  const about = useLaptop(lid ?? 0);
  const { msgs, busy, err, capped, ask, push, rate, stop, reset } = useConversation();
  const [draft, setDraft] = useState("");
  const [votes, setVotes] = useState<Record<number, boolean>>({});
  const [orb, setOrb] = useState(300);
  const end = useRef<HTMLDivElement>(null);
  const asked = useRef(false);

  const send = async (text: string, c: ChatCtx | undefined = ctx) => {
    setDraft("");
    if (!(await ask(text, c))) setDraft(text); // nothing came back: give the question back
  };
  const say = (text: string) => (text === PICK ? push(PICK, { content: "What will you use it for mostly?", ui: { type: "use" } }) : send(text));
  const soon = (what: string) => toast(`${what} is coming soon.`);

  // A question handed over from another page (?q=) is asked once, then dropped from the URL.
  useEffect(() => {
    if (!q || asked.current) return;
    asked.current = true;
    say(q);
    navigate({ search: (s) => ({ ...s, q: undefined }), replace: true });
  }, [q]);

  useEffect(() => end.current?.scrollIntoView({ block: "end" }), [msgs]);
  // Short phones get a smaller orb, so the chips still sit above the composer.
  useEffect(() => setOrb(innerHeight < 780 ? Math.round(Math.min(300, innerHeight * 0.26)) : 300), []);

  const chatting = msgs.length > 0;
  const brief = briefOf(msgs);
  const last = msgs.length - 1;
  const lastIsAnswer = !busy && last > 0 && msgs[last].role === "assistant" && !msgs[last].ui && !!msgs[last].content;

  // Under the latest answer: "Compare these two" when it showed two cards, then the model's own follow-ups. Max 3.
  const follow = lastIsAnswer ? [...(ids(msgs[last].content).length >= 2 ? [COMPARE] : []), ...pills(msgs[last].content)].filter((p, i, a) => a.indexOf(p) === i).slice(0, 3) : [];
  const tap = (p: string) => {
    const two = ids(msgs[last].content);
    if (p === COMPARE && two.length >= 2) push(COMPARE, { content: "Here is where each one wins.", ui: { type: "compare", ids: [two[0], two[1]] } });
    else send(p);
  };
  const pickUse = (u: (typeof USES)[number]) => push(u.label, { content: `${u.say}\n\nHow much are you comfortable spending?`, ui: { type: "budget" } });
  const askAbout = (l: LaptopT) => send(`Tell me more about the ${l.title}`, { type: "laptop", id: l.id });

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[640px] flex-col">
      {chatting ? (
        <>
          <div className="flex items-center gap-3 pt-3 pr-5 pl-3">
            <Circle label="Back" onClick={() => history.back()}>
              <ArrowLeft size={22} strokeWidth={1.7} />
            </Circle>
            <div className="min-w-0 flex-1">
              <h1 className="text-[22px] font-semibold tracking-tight">
                Kaido <span className="font-normal">AI</span>
              </h1>
              <div className="truncate text-[15px] text-[#6b6b70]">{about ? `Asking about ${about.title}` : "Your personal laptop assistant"}</div>
            </div>
            <Circle label="New chat" onClick={reset}>
              <X size={22} strokeWidth={1.7} />
            </Circle>
          </div>

          <div className="flex-1 space-y-3 pt-[18px] pr-3.5 pl-2.5">
            <div className="flex items-start gap-2.5">
              <Orb size={58} />
              <div>
                <div className="mt-1 text-xl font-semibold tracking-tight">Hey there! 👋</div>
                <p className="mt-1 text-[15px] leading-snug text-[#55555a]">I'm Kaido AI. Tell me what you need, and I'll find the right laptop.</p>
              </div>
            </div>
            {msgs.map((m, i) => {
              if (m.role === "user")
                return (
                  <div key={i} className="flex justify-end">
                    <div className="max-w-[78%] rounded-[26px_26px_8px_26px] bg-ink px-[18px] py-4 text-[15px] leading-snug whitespace-pre-wrap text-white">{m.content}</div>
                  </div>
                );
              const bs = bubbles(m.content),
                cards = ids(m.content),
                open = i === last && !busy; // a question's card only while it waits for its answer
              return (
                <div key={i} className="space-y-3">
                  {(bs.length ? bs : [""]).map((b, j) => (
                    // One orb per answer, level with the top of its first bubble.
                    <div key={j} className={`flex items-start gap-2.5 ${j ? "-mt-1.5" : ""}`}>
                      <div className="w-[58px] shrink-0">{j === 0 && <Orb size={58} />}</div>
                      <div className={`max-w-[78%] bg-white px-[18px] py-3.5 text-[15px] leading-snug whitespace-pre-wrap ${j ? "rounded-[8px_26px_26px_8px]" : "rounded-[26px_26px_26px_8px]"}`}>
                        {b ? parts(b).map((p, k) => (k % 2 ? <Name key={k} id={Number(p)} /> : p)) : busy && i === last ? <span className="animate-pulse text-mute">Thinking…</span> : null}
                        {m.stopped && j === bs.length - 1 && <span className="mt-1 block text-xs text-mute">Stopped</span>}
                      </div>
                    </div>
                  ))}
                  {m.ui?.type === "use" && open && <UseTiles onPick={pickUse} />}
                  {m.ui?.type === "budget" && open && <BudgetCard gaming={brief.use === "game" || brief.use === "media"} onDone={(v) => send(`Up to ${money(v)}`)} />}
                  {m.ui?.type === "compare" && <Compare ids={m.ui.ids} />}
                  {cards.length > 0 && (
                    <div className="flex gap-2.5 overflow-x-auto pl-2 [scrollbar-width:none]">
                      {cards.map((id, k) => (
                        <Rec key={id} id={id} best={k === 0} brief={brief} other={cards.length === 2 ? cards[1 - k] : undefined} onAsk={askAbout} />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
            {err !== null && <p className="px-2 text-sm text-red-600">{err === 429 ? "Slow down a little, try again in a minute." : "Something broke. Try again in a minute."}</p>}
            {lastIsAnswer && (
              <div className="grid gap-1.5 pr-2.5 pl-2">
                {follow.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {follow.map((p) => (
                      <button key={p} type="button" onClick={() => tap(p)} className="h-9 rounded-full bg-white px-3.5 text-[13px] font-medium transition active:scale-95">
                        {p}
                      </button>
                    ))}
                  </div>
                )}
                <div className="-ml-1.5 flex gap-0.5">
                  {[true, false].map((up) => (
                    <button
                      key={String(up)}
                      type="button"
                      aria-label={up ? "Good answer" : "Bad answer"}
                      aria-pressed={votes[last] === up}
                      onClick={() => {
                        setVotes((v) => ({ ...v, [last]: up }));
                        rate(last, up);
                      }}
                      className={`grid size-[34px] place-items-center rounded-full ${votes[last] === up ? "bg-white text-ink" : "text-mute hover:text-ink"}`}
                    >
                      {up ? <ThumbsUp size={16} fill={votes[last] === up ? "currentColor" : "none"} /> : <ThumbsDown size={16} fill={votes[last] === up ? "currentColor" : "none"} />}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div ref={end} />
          </div>
        </>
      ) : (
        <div className="flex flex-1 flex-col">
          <div className="flex justify-between px-[22px] pt-3.5">
            <Circle label="Back" onClick={() => history.back()}>
              <ArrowLeft size={22} strokeWidth={1.7} />
            </Circle>
            <Circle label="Start over" onClick={reset}>
              <RotateCcw size={20} strokeWidth={1.7} />
            </Circle>
          </div>
          <h1 className="mt-4 text-center text-[34px] font-semibold tracking-[-0.04em] [@media(min-height:780px)]:mt-[clamp(28px,7dvh,72px)]">Ask Kaido</h1>
          <p className="mx-auto mt-2.5 max-w-[300px] text-center text-base leading-snug text-[#707074]">
            {about ? `Ask anything about the ${about.title}.` : "Tell me what you need, and I'll find your perfect laptop."}
          </p>
          <div className="my-auto grid place-items-center py-3">
            <Orb size={orb} label="Kaido AI" />
          </div>
          <div className="grid justify-items-center gap-2 overflow-hidden">
            {CHIPS.map((row, r) => (
              <div key={r} className="flex gap-2 whitespace-nowrap">
                {row.map(([Icon, label]) => (
                  <button key={label} type="button" onClick={() => say(label)} className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-white px-4 text-[14.5px] font-medium transition active:scale-95">
                    <Icon size={19} strokeWidth={1.7} /> {label}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className={`sticky bottom-0 bg-gradient-to-b from-canvas/0 to-canvas to-30% px-3.5 pb-6 ${chatting ? "pt-6" : "pt-3.5"}`}>
        {capped ? (
          <div className="rounded-[34px] bg-white p-6 text-[15px]">
            That's a long chat.{" "}
            <button type="button" onClick={reset} className="underline">
              Start a new one
            </button>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!busy) send(draft);
            }}
            className="flex h-[132px] flex-col justify-between rounded-[34px] bg-white pt-5 pr-4 pb-4 pl-6"
          >
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
              maxLength={MAX}
              rows={2}
              aria-label="Your question"
              placeholder={chatting ? "Ask about laptops…" : "Ask about specs and prices…"}
              className="resize-none bg-transparent text-base outline-none placeholder:text-[#6c6c70]"
            />
            <div className="-ml-2 flex items-center gap-2">
              {/* ponytail: attachments and voice are buttons only for now (owner: voice comes later). */}
              <button type="button" aria-label="Add a photo or file" onClick={() => soon("Adding photos and files")} className="mr-auto grid size-[46px] place-items-center rounded-full bg-chip">
                <Plus size={22} strokeWidth={1.7} />
              </button>
              <button type="button" onClick={() => soon("Voice mode")} className="inline-flex h-[46px] items-center gap-2 rounded-full bg-white px-[18px] text-[17px] font-medium shadow-[inset_0_0_0_1px_#d9d9dc]">
                <AudioLines size={20} strokeWidth={1.7} /> Voice
              </button>
              {busy ? (
                <button type="button" onClick={stop} className="inline-flex h-[46px] items-center gap-2 rounded-full bg-chip px-[18px] text-[17px] font-medium">
                  <Square size={16} fill="currentColor" /> Stop
                </button>
              ) : (
                <button type="submit" disabled={!draft.trim()} className="inline-flex h-[46px] items-center gap-2 rounded-full bg-chip px-[18px] text-[17px] font-medium disabled:opacity-50">
                  <Send size={20} strokeWidth={1.7} /> Send
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

