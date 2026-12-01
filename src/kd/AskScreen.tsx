import { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate, useRouteContext, useSearch } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowDown, ArrowLeft, AudioLines, Plus, RotateCcw, Square, ThumbsDown, ThumbsUp } from "lucide-react";
import type { LaptopT } from "@/interfaces/laptopT";
import { MAX, useConversation, type ChatCtx, type Msg } from "@/components/chat/useConversation";
import { Circle, Icon, Tile, money } from "./ui";
import Orb from "./Orb";
import { BudgetCard, Compare, Rec, USES, UseTiles, useLaptop, type Brief } from "./AskCards";
import { CHOICES, ChoiceCard, answerOf, askOf, isCard } from "./Choices";
import { getVoiceOn, toggleVoice } from "@/server/voicelog";

// The voice models and their code load only when Voice is pressed.
const VoiceMode = lazy(() => import("./voice/VoiceMode"));

// Shopper sentences, not categories (cold-reader rule). "Help me pick a laptop" starts the guided questions;
// the rest go to the AI as typed.
const PICK = "Help me pick a laptop";
// Short labels so every chip fits fully on a 360px phone; a tap sends the full question. Tile colours match the home
// page's uses. Condition questions ("Like-new?", "Is used safe?") stay off the first screen: used never leads (owner rule).
const CHIPS: [string, string, string, string][][] = [
  [["t-blue", "laptop_mac", "Help me pick", PICK], ["t-red", "sports_esports", "Gaming under 2k ₾", "Gaming under 2,000 ₾"]],
  [["t-yellow", "air", "Light for travel", "Light for travel"], ["t-green", "savings", "Under 1,500 ₾", "Something good under 1,500 ₾"]],
  [["t-graphite", "compare_arrows", "Compare two", "Compare two laptops"], ["t-blue", "school", "For university", "A laptop for university"]],
];
const COMPARE = "Compare these two";
const BOX = 118; // the field grows to about five lines, then scrolls
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// Typing dots while the first words are on their way.
const Dots = () => (
  <span role="status" aria-label="The assistant is typing" className="flex h-5 items-center gap-1.5">
    {[0, 160, 320].map((d) => (
      <i key={d} className="size-[7px] rounded-full bg-mute opacity-40 motion-safe:animate-pulse" style={{ animationDelay: `${d}ms` }} />
    ))}
  </span>
);

// An answer: [l:ID] codes become linked names and cards; a last line [f:a|b|c] holds the model's follow-ups (also
// hidden while it streams in); [ask:x] after a question shows its card (Choices.tsx); a blank line starts a new bubble.
const FOLLOW = /\n*\[f:([^\]]*)\]?\s*$/;
const MARK = /\s*\[(?:ask:\w+|end)\]/g;
const pills = (s: string) => (s.replace(MARK, "").match(FOLLOW)?.[1] ?? "").split("|").map((p) => p.trim()).filter((p) => p && p.length <= 40);
const body = (s: string) => s.replace(MARK, "").replace(FOLLOW, "");
const bubbles = (s: string) => body(s).split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
const parts = (s: string) => s.split(/\[l:(\d+)\]/);
const ids = (s: string) => [...new Set([...s.matchAll(/\[l:(\d+)\]/g)].map((m) => Number(m[1])))];

// The guided answers, read back from the conversation: what was tapped (or typed the same way) after each card's question,
// the site's scripted ones (ui) and the model's ([ask:x]).
function briefOf(msgs: Msg[]): Brief {
  const b: Brief = {};
  msgs.forEach((m, i) => {
    const next = msgs[i + 1]?.content;
    if (!next || m.role !== "assistant") return;
    const k = m.ui?.type ?? askOf(m.content);
    if (k === "use") b.use = USES.find((u) => u.label === next)?.k ?? b.use;
    else if (k === "budget") b.budget = Number(next.replace(/\D/g, "")) || b.budget;
    else if (k) Object.assign(b, answerOf(k, next));
  });
  return b;
}

// The voice switch, top centre of /ask, for the admin only (where the orb skin switcher was): voice mode spends Groq
// quota, so it's on just for a demo. Off hides the Voice button and the voice routes refuse.
function VoiceSwitch({ on }: { on: boolean }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const set = async (v: boolean) => {
    if (busy || v === on) return;
    setBusy(true);
    qc.setQueryData(["voice-on"], await toggleVoice({ data: { on: v } }).finally(() => setBusy(false)));
  };
  return (
    <div role="group" aria-label="Voice mode for shoppers" className="fixed top-5 left-1/2 z-[9999] flex -translate-x-1/2 gap-0.5 rounded-full bg-[#18181b] p-[3px] text-[13px] font-bold shadow-[0_4px_16px_#0003]">
      {[false, true].map((v) => (
        <button key={String(v)} type="button" aria-pressed={on === v} disabled={busy} onClick={() => set(v)} className={`rounded-full px-3 py-1.5 transition-colors ${on === v ? "bg-white text-[#18181b]" : "text-white"}`}>
          {v ? "Voice on" : "Voice off"}
        </button>
      ))}
    </div>
  );
}

// The card for the model's question ([ask:x]): the older use and budget cards, or a consultation card. A tap answers it.
function Ask({ k, gaming, send }: { k?: string; gaming: boolean; send: (text: string) => void }) {
  if (!isCard(k)) return null;
  if (k === "use") return <UseTiles onPick={(u) => send(u.label)} />;
  if (k === "budget") return <BudgetCard gaming={gaming} onDone={(v) => send(`Up to ${money(v)}`)} />;
  return (
    <div className="pl-2">
      <ChoiceCard set={CHOICES[k]} onPick={(say) => send(say)} />
    </div>
  );
}

function Name({ id }: { id: number }) {
  const l = useLaptop(id);
  return (
    <Link to="/laptop/$laptopId" params={{ laptopId: String(id) }} className="font-medium underline underline-offset-2 [overflow-wrap:anywhere]">
      {l?.title ?? "this laptop"}
    </Link>
  );
}

export default function AskScreen() {
  const { q, l: lid } = useSearch({ from: "/ask" });
  const navigate = useNavigate({ from: "/ask" });
  const ctx: ChatCtx | undefined = lid ? { type: "laptop", id: lid } : undefined;
  const about = useLaptop(lid ?? 0);
  const { ready, msgs, busy, err, capped, ask, push, rate, stop, reset: clear, ids: logIds } = useConversation({ fresh: !!lid && !q, asking: !!q });
  const [draft, setDraft] = useState("");
  const [votes, setVotes] = useState<Record<number, boolean>>({});
  const [orb, setOrb] = useState(300);
  const [away, setAway] = useState(false); // the reader scrolled up: the down button shows
  const [used, setUsed] = useState(false); // the field was used: on phones the AI line gives its room back
  const [voice, setVoice] = useState(false);
  // Voice mode spends Groq quota: the button shows only while the admin has it on (/admin/voice).
  const voiceOn = useQuery({ queryKey: ["voice-on"], queryFn: () => getVoiceOn(), staleTime: 60_000 }).data;
  const admin = useRouteContext({ from: "__root__", select: (c) => !!c.user?.admin });
  const root = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const middle = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const hand = useRef(false); // the reader's own scroll (wheel, finger, drag): only that lets go of the end
  const stick = useRef(true); // new content scrolls into view only while the reader is at the end
  const asked = useRef(false);
  const reset = () => {
    clear();
    setVotes({});
    setDraft("");
  };
  const back = () => (history.length > 1 ? history.back() : navigate({ to: "/" }));

  const send = async (text: string, c: ChatCtx | undefined = ctx) => {
    setDraft("");
    if (!(await ask(text, c))) setDraft(text); // nothing came back: give the question back
  };
  const say = (text: string) => (text === PICK ? push(PICK, { content: "What will you use it for mostly?", ui: { type: "use" } }) : send(text));
  const soon = (what: string) => toast(`${what} is coming soon.`);

  // A question handed over from another page (?q=) is asked once, then dropped from the URL.
  useEffect(() => {
    if (!q || asked.current || !ready) return;
    asked.current = true;
    say(q);
    navigate({ search: (s) => ({ ...s, q: undefined }), replace: true });
  }, [q, ready]);

  // One page, no page scroll: the messages are the only scroller and the field sits at the bottom. The phone's keyboard
  // shrinks the page itself (interactive-widget in the viewport, Chromium); Safari doesn't, so the visual viewport sets
  // the height (norchi's Sheet.tsx). ponytail: Safari may slide the page up first before this snaps it back; needs an iPhone.
  useEffect(() => {
    const el = root.current,
      vv = visualViewport,
      html = document.documentElement,
      was = html.style.overflow;
    html.style.overflow = "hidden";
    const sync = () => {
      const fit = !!vv && vv.scale < 1.01; // pinch zoom shrinks it too
      el?.style.setProperty("--vvh", fit ? `${vv.height}px` : "");
      el?.style.setProperty("--vvt", fit ? `${vv.offsetTop}px` : "");
    };
    sync();
    vv?.addEventListener("resize", sync);
    vv?.addEventListener("scroll", sync);
    // Mouse and keyboard users land in the field; a phone's keyboard would cover the chips.
    if (matchMedia("(pointer: fine)").matches) box.current?.focus({ preventScroll: true });
    return () => {
      html.style.overflow = was;
      vv?.removeEventListener("resize", sync);
      vv?.removeEventListener("scroll", sync);
    };
  }, []);

  const chatting = msgs.length > 0;
  const toEnd = (smooth = false) => scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: smooth && !reduced() ? "smooth" : "auto" });
  // Anything that grows the thread (a streaming answer, tiles, cards, a keyboard shrinking the page) keeps the end in view
  // while the reader is there; a reader who scrolled up stays put and gets the down button.
  useEffect(() => {
    const ro = new ResizeObserver(() => {
      if (stick.current) toEnd();
      else setAway(true);
    });
    if (inner.current) ro.observe(inner.current);
    if (scroller.current) ro.observe(scroller.current);
    return () => ro.disconnect();
  }, [ready]);
  // A new message is always the reader's own doing (a question, a tap): follow it.
  useEffect(() => {
    stick.current = true;
    hand.current = false;
    setAway(false);
    toEnd();
  }, [msgs.length]);

  // The empty state never scrolls: the orb takes whatever room the chips and the field leave, smaller on short phones
  // and with the keyboard up, gone when there's no room.
  useLayoutEffect(() => {
    const el = middle.current;
    if (!el) return;
    const fit = () => setOrb(Math.max(0, Math.min(300, Math.floor(el.clientHeight - 16))));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [chatting, ready]);

  // The field grows with its text up to BOX, then scrolls; no scrollbar below that.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, BOX)}px`;
    el.style.overflowY = el.scrollHeight > BOX ? "auto" : "hidden";
  }, [draft, capped]);

  const brief = briefOf(msgs);
  const last = msgs.length - 1;
  const lastIsAnswer = !busy && last > 0 && msgs[last].role === "assistant" && !msgs[last].ui && !!msgs[last].content;

  // Under the latest answer: "Compare these two" when it showed two cards, then the model's own follow-ups. Max 3.
  const follow = lastIsAnswer && !isCard(askOf(msgs[last].content)) ? [...(ids(msgs[last].content).length >= 2 ? [COMPARE] : []), ...pills(msgs[last].content)].filter((p, i, a) => a.indexOf(p) === i).slice(0, 3) : [];
  const tap = (p: string) => {
    const two = ids(msgs[last].content);
    if (p === COMPARE && two.length >= 2) push(COMPARE, { content: "Here is where each one wins.", ui: { type: "compare", ids: [two[0], two[1]] } });
    else send(p);
  };
  const pickUse = (u: (typeof USES)[number]) =>
    u.k === "any" ? push(u.label, { content: u.say }) : push(u.label, { content: `${u.say}\n\nHow much are you comfortable spending?`, ui: { type: "budget" } });
  const askAbout = (l: LaptopT) => send(`Tell me more about the ${l.title}`, { type: "laptop", id: l.id });

  return (
    <div ref={root} className="fixed inset-x-0 top-[var(--vvt,0px)] mx-auto flex h-[var(--vvh,100dvh)] w-full max-w-[640px] flex-col overflow-hidden">
      {admin && voiceOn !== undefined && <VoiceSwitch on={voiceOn} />}
      {chatting ? (
        <div className="flex shrink-0 items-center gap-3 pt-3 pr-5 pl-3">
          <Circle label="Back" onClick={back}>
            <ArrowLeft size={22} strokeWidth={1.7} />
          </Circle>
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-[20px] font-bold tracking-tight">Kaido assistant</h1>
            <div className="truncate text-[14px] text-mute">{about ? `Asking about ${about.title}` : "Knows every laptop in the shop"}</div>
          </div>
          <Circle label="New chat" onClick={reset}>
            <Plus size={22} strokeWidth={1.7} />
          </Circle>
        </div>
      ) : (
        <>
          <div className="flex shrink-0 justify-between px-[22px] pt-3.5">
            <Circle label="Back" onClick={back}>
              <ArrowLeft size={22} strokeWidth={1.7} />
            </Circle>
            <Circle label="Start over" onClick={reset}>
              <RotateCcw size={20} strokeWidth={1.7} />
            </Circle>
          </div>
          <h1 className="mx-auto mt-4 max-w-[340px] shrink-0 text-center font-display text-[30px] leading-[1.1] font-extrabold tracking-[-0.03em] text-balance [@media(min-height:780px)]:mt-[clamp(28px,7dvh,72px)]">
            What laptop are you looking for?
          </h1>
          <p className="mx-auto mt-2.5 max-w-[300px] shrink-0 text-center text-base leading-snug text-[#707074]">
            {about ? `Ask anything about the ${about.title}.` : "Tell me what it's for and roughly what you want to spend."}
          </p>
        </>
      )}

      {/* The one scroller (the empty state doesn't scroll at all). Hidden until the saved chat is looked up, so a resumed
          chat doesn't flash the empty screen first. */}
      <div className={`relative min-h-0 flex-1 ${ready ? "" : "invisible"}`}>
        <div
          ref={scroller}
          onScroll={(e) => {
            const el = e.currentTarget;
            const near = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
            if (near) hand.current = false;
            // Content growing or loading images also moves the scroll position: those must not count as "scrolled up".
            if (near || hand.current) {
              stick.current = near;
              setAway(!near);
            }
          }}
          onWheel={() => (hand.current = true)}
          onTouchMove={() => (hand.current = true)}
          onPointerDown={() => (hand.current = true)}
          onKeyDown={() => (hand.current = true)}
          className={`h-full overflow-x-hidden overscroll-contain ${chatting ? "overflow-y-auto" : "overflow-y-hidden"}`}
        >
          {chatting ? (
            <div ref={inner} className="space-y-3 pt-[18px] pr-3.5 pb-4 pl-2.5">
              <div className="flex items-start gap-2.5">
                <Orb size={58} />
                <div className="min-w-0">
                  <div className="mt-1 font-display text-xl font-bold tracking-tight">Hi, I'm the Kaido assistant</div>
                  <p className="mt-1 text-[15px] leading-snug text-ink-2">Tell me what you need the laptop for, and I'll find the ones that fit.</p>
                </div>
              </div>
              {msgs.map((m, i) => {
                if (m.role === "user")
                  return (
                    <div key={i} className="flex justify-end">
                      <div className="max-w-[78%] rounded-[26px_26px_8px_26px] bg-acc px-[18px] py-4 text-[15px] leading-snug whitespace-pre-wrap text-white [overflow-wrap:anywhere]">{m.content}</div>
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
                        <div className={`min-w-0 max-w-[78%] bg-white px-[18px] py-3.5 text-[15px] leading-snug whitespace-pre-wrap [overflow-wrap:anywhere] ${j ? "rounded-[8px_26px_26px_8px]" : "rounded-[26px_26px_26px_8px]"}`}>
                          {b ? parts(b).map((p, k) => (k % 2 ? <Name key={k} id={Number(p)} /> : p)) : busy && i === last ? <Dots /> : null}
                          {m.stopped && j === bs.length - 1 && <span className="mt-1 block text-xs text-mute">Stopped</span>}
                        </div>
                      </div>
                    ))}
                    {m.ui?.type === "use" && open && <UseTiles onPick={pickUse} />}
                    {m.ui?.type === "budget" && open && <BudgetCard gaming={brief.use === "game" || brief.use === "media"} onDone={(v) => send(`Up to ${money(v)}`)} />}
                    {m.ui?.type === "compare" && <Compare ids={m.ui.ids} />}
                    {open && !m.ui && <Ask k={askOf(m.content)} gaming={!!brief.games || brief.use === "game" || brief.use === "media"} send={send} />}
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
              {err !== null && (
                <p role="alert" className="px-2 text-sm text-red-600">
                  {err === 429 ? "Slow down a little, try again in a minute." : "Something broke. Try again in a minute."}
                </p>
              )}
              {lastIsAnswer && (
                // Fades in once the answer has settled: nothing above it moves.
                <div className="grid gap-1.5 pl-2 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-500 motion-safe:fill-mode-backwards motion-safe:delay-300">
                  {follow.length > 0 && (
                    <div className="-mr-3.5 flex gap-2 overflow-x-auto pr-3.5 [scrollbar-width:none]">
                      {follow.map((p) => (
                        <button key={p} type="button" onClick={() => tap(p)} className="kd-pill plain h-9 shrink-0 text-[13px]">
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
            </div>
          ) : (
            <div className="flex h-full flex-col">
              <div ref={middle} className="grid min-h-0 flex-1 place-items-center overflow-hidden">
                {orb > 60 && <Orb size={orb} label="Kaido assistant" />}
              </div>
              <div className="grid shrink-0 justify-items-center gap-2 px-3 pb-1">
                {CHIPS.map((row, r) => (
                  <div key={r} className="flex flex-wrap justify-center gap-2">
                    {row.map(([c, icon, label, q]) => (
                      <button key={label} type="button" onClick={() => say(q)} className="kd-pill shrink-0">
                        <Tile c={c} icon={icon} size={28} /> {label}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        {chatting && away && (
          <button
            type="button"
            aria-label="Scroll to the end"
            onClick={() => {
              stick.current = true;
              setAway(false);
              toEnd(true);
            }}
            className="absolute bottom-2 left-1/2 z-10 grid size-10 -translate-x-1/2 place-items-center rounded-full bg-white shadow-[0_2px_10px_rgba(0,0,0,.14)] motion-safe:animate-in motion-safe:fade-in-0"
          >
            <ArrowDown size={19} strokeWidth={1.8} />
          </button>
        )}
      </div>

      <div className="shrink-0 px-3.5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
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
            className="relative flex min-h-[132px] flex-col justify-between rounded-[34px] bg-white pt-5 pr-4 pb-4 pl-6"
          >
            <textarea
              ref={box}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onFocus={() => setUsed(true)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
              maxLength={MAX}
              rows={2}
              enterKeyHint="send"
              aria-label="Your question"
              placeholder={chatting ? "Ask about laptops…" : "Ask about specs and prices…"}
              className="block w-full resize-none bg-transparent text-base outline-none [scrollbar-width:none] placeholder:text-[#6c6c70] [&::-webkit-scrollbar]:hidden"
            />
            {draft.length > MAX - 100 && <span className="pointer-events-none absolute top-1.5 right-6 text-[11px] text-mute tabular-nums">{MAX - draft.length}</span>}
            <div className="-ml-2 flex items-center gap-2">
              {/* ponytail: attachments are a button only for now. */}
              <button type="button" aria-label="Add a photo or file" onClick={() => soon("Adding photos and files")} className="mr-auto grid size-[46px] place-items-center rounded-full bg-chip">
                <Plus size={22} strokeWidth={1.7} />
              </button>
              {voiceOn && (
                <button type="button" onClick={() => setVoice(true)} className="kd-btn-white [--h:46px]">
                  <AudioLines size={19} strokeWidth={1.8} /> Voice
                </button>
              )}
              {/* Keys: without them React reuses one <button> for both, and the click on Stop can submit the question again. */}
              {busy ? (
                <button key="stop" type="button" onClick={stop} className="kd-btn-white [--h:46px]">
                  <Square size={16} fill="currentColor" /> Stop
                </button>
              ) : (
                <button
                  key="send"
                  type="submit"
                  disabled={!draft.trim()}
                  className="kd-btn [--h:46px] disabled:pointer-events-none disabled:opacity-40"
                >
                  <Icon name="arrow_upward" className="text-[20px]" /> Send
                </button>
              )}
            </div>
          </form>
        )}
        {/* The AI label: one quiet line; once the field has been used it leaves phones (kept for screen readers). */}
        <p className={`mt-2 text-center text-[11px] leading-snug text-mute ${used ? "max-md:sr-only" : ""}`}>The assistant can be wrong. Check the details before you buy.</p>
      </div>
      {voice && (
        <Suspense fallback={null}>
          <VoiceMode msgs={msgs} push={push} ids={logIds} ctx={ctx} onClose={() => setVoice(false)} />
        </Suspense>
      )}
    </div>
  );
}
