// Voice mode: full screen, the orb, one line of what's said, the laptops' cards. No models in the browser except
// Silero VAD (2 MB, hears when the shopper talks and stops). The clip goes to Groq Whisper (/api/voice/hear), the
// words to /api/chat (voice: short spoken rules, Gemini at minimal thinking), each sentence to Groq Orpheus
// (/api/voice/say) as soon as it's complete. Talking over Kaido stops it; an interruption that turns out empty gets
// "say it again". When Kaido asks what the laptop is for or the budget, the text chat's guided cards show as tap answers.
// A minute of quiet, or a goodbye, pauses it: the mic closes until a tap. Turns join the chat's history (push), so text
// and voice share one conversation. Every session is logged (/api/voice/log: what the screen showed, what was heard,
// taps, cuts, timings) and replays here from the admin (/admin/voice).
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Columns2, Mic, X } from "lucide-react";
import type { MicVAD } from "@ricky0123/vad-web";
import type { ChatCtx, Msg } from "@/components/chat/useConversation";
import type { LaptopT } from "@/interfaces/laptopT";
import Orb from "../Orb";
import { AnalyserLevels, type LevelSource } from "../orb/audio";
import { BudgetCard, Compare, Rec, UseTiles, type Brief } from "../AskCards";
import { CHOICES, ChoiceCard, askOf, isCard } from "../Choices";
import { Circle, money } from "../ui";
import { clipDb, fit, followUps, frameDb, plainCodes, roomDb, sentences, speakable, wav, type Ev, type Note, type Screen } from "./speech";

// Knobs. SILENCE is the biggest single wait in a turn (the library's default is 1400 ms); too short and people
// get cut off mid-thought. ponytail: a fixed pause; Smart Turn (an open end-of-turn model) if cut-offs show up.
const SILENCE = 550;
const LISTEN = { positiveSpeechThreshold: 0.3, negativeSpeechThreshold: 0.25 };
// While Kaido talks: its own voice leaking into the mic (no echo cancellation) must not count as the shopper.
const OVER = { positiveSpeechThreshold: 0.6, negativeSpeechThreshold: 0.45 };
// Loud rooms (owner 2026-12-03: music was answered instead of him). A turn counts only when it's MARGIN dB louder
// than the room's usual level: the shopper talks into the phone, music and TVs are across the room. A room at LOUD dB
// or more also listens strictly, like while Kaido talks, and needs a longer stretch of speech. Calibration knobs: the
// voice log's "Ignored a sound" lines show both numbers; raise MARGIN if music still gets through, lower it if the
// shopper gets ignored.
const MARGIN = 8;
const LOUD = -45;
const ROOM_FRAMES = 190; // about 6 s of the detector's 32 ms frames
const CALM = { ...LISTEN, minSpeechMs: 250 };
const STRICT = { ...OVER, minSpeechMs: 400 };
const NOISY = "It's loud here. Hold the phone closer when you speak.";
const AGAIN = "Sorry, I didn't catch that. Could you say it again?";
const IDLE = 60_000; // this long without the shopper speaking: pause and close the mic
const MIC = "Kaido needs the microphone for voice. Allow it in the browser, or type instead.";
const AUDIO = { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true };
const VAD = "https://cdn.jsdelivr.net/npm/@ricky0123/vad-web@0.0.31/dist/"; // ponytail: CDN; copy into /public before launch
const ORT = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/"; // must match vad-web's onnxruntime-web

type Phase = "loading" | "listening" | "thinking" | "talking" | "paused" | "error";
type Timing = { stt: number; llm: number; tts: number; gen: number; total: number };

const cardIds = (s: string) => [...new Set([...s.matchAll(/\[l:(\d+)[\]|]/g)].map((m) => Number(m[1])))];

type Props = {
  msgs: Msg[];
  push: (user: string, reply: Omit<Msg, "role">) => void;
  ids: () => { cid: string; did?: string }; // the chat's log ids
  ctx?: ChatCtx;
  onClose: () => void;
  replay?: (Partial<Screen> & { t: number })[]; // a logged session's screens: no mic, no voice, nothing logged
  groq?: boolean; // Kaido speaks with Groq Orpheus (the visitor chose it with the switch); else no sound, the answer shows as text
  switcher?: ReactNode; // the "Silent / Groq voice" switch, shown above the orb to every visitor
};

export default function VoiceMode({ msgs, push, ids, ctx, onClose, replay, groq = false, switcher }: Props) {
  const [phase, setPhase] = useState<Phase>("loading");
  const [line, setLine] = useState("");
  const [cards, setCards] = useState<number[]>([]);
  const [pills, setPills] = useState<string[]>([]); // the model's follow-ups, to tap instead of speaking
  const [guide, setGuide] = useState<string | null>(null); // a guided card for Kaido's question: use, budget or a CHOICES set
  const [brief, setBrief] = useState<Brief>({}); // what the cards were tapped to, for "Why it fits you"
  const [compare, setCompare] = useState<[number, number] | null>(null); // the two laptops side by side
  const [top, setTop] = useState<number | null>(null); // the card on top of the stack (default: the last one named)
  const [dx, setDx] = useState(0); // the top card following a finger
  const dragX = useRef<number | null>(null);
  const [mic, setMic] = useState<LevelSource | null>(null);
  const [out, setOut] = useState<LevelSource | null>(null);
  const [timings, setTimings] = useState<Timing[]>([]);
  const [orb] = useState(() => Math.round(Math.min(300, innerWidth * 0.72, innerHeight * 0.36)));
  const debug = !replay && (import.meta.env.DEV || location.search.includes("timings"));
  // Latest props for the engine, which is set up once.
  const live = useRef({ msgs, push, ids, ctx, groq });
  live.current = { msgs, push, ids, ctx, groq };
  const ask = useRef<(text: string, keep?: boolean) => void>(() => {});
  // ?demo=N (dev): one scripted moment of a turn, no mic, Groq or Gemini; for screenshots and design rounds.
  const demo = useRef(import.meta.env.DEV ? new URLSearchParams(location.search).get("demo") : null).current;
  const script = useRef(replay ?? (demo !== null ? [{ t: 0, ...(DEMO[Number(demo)] ?? DEMO[0]) }] : null)).current;
  const wake = useRef(() => {});
  const audio = useRef<AudioContext | null>(null);

  // The session log: a screen line whenever what's shown changes, plus what happened (note); sent after every turn.
  const rec = useRef({ sid: crypto.randomUUID(), t0: performance.now(), ev: [] as Ev[] });
  const note = (e: Note) => script || rec.current.ev.push({ t: Math.round(performance.now() - rec.current.t0), ...e });
  const flush = () => {
    const ev = rec.current.ev.splice(0);
    if (!ev.length || script) return;
    const body = JSON.stringify({ sid: rec.current.sid, ...live.current.ids(), ev });
    fetch("/api/voice/log", { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body }).catch(() => {});
  };
  useEffect(() => {
    note({ k: "screen", phase, line, cards, guide, compare, pills });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, line, cards, guide, compare, pills]);
  useEffect(() => {
    addEventListener("pagehide", flush); // a closed tab never unmounts
    return () => (removeEventListener("pagehide", flush), flush());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!script) return;
    const show = (s: Partial<Screen> & { brief?: Brief }) => {
      setPhase((s.phase as Phase) ?? "listening");
      setLine(s.line ?? "");
      setCards(s.cards ?? []);
      setPills(s.pills ?? []);
      setGuide(s.guide ?? null);
      setCompare(s.compare ?? null);
      setBrief(s.brief ?? {});
      setTop(null);
    };
    const timers = script.map((s) => setTimeout(() => show(s), s.t));
    if (demo === null) return () => timers.forEach(clearTimeout);
    let t: ReturnType<typeof setTimeout>;
    ask.current = (text, keep) => {
      clearTimeout(t);
      setLine(text);
      setPhase("thinking");
      setPills([]);
      setGuide(null);
      if (!keep) setCards([]);
      if (text === COMPARE) t = setTimeout(() => show(DEMO[5]), 1200);
    };
    return () => (clearTimeout(t), timers.forEach(clearTimeout));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (script) return;
    const ac = (audio.current = new AudioContext());
    const gain = ac.createGain();
    const an = ac.createAnalyser();
    an.fftSize = 1024;
    an.smoothingTimeConstant = 0.55;
    gain.connect(an);
    an.connect(ac.destination);
    setOut(new AnalyserLevels(an));
    let vad: MicVAD | null = null;
    let stream: MediaStream | null = null;
    let dead = false;

    // The turn. Anything tagged with an older `turn` is dropped; `abort` cancels its requests (clip, answer, voice).
    let state: Phase = "loading";
    let turn = 0;
    let abort = new AbortController();
    let asked = ""; // the shopper's words ("" for a line of Kaido's own: greeting, "say it again")
    let said: string[] = []; // the reply's pieces as written (with card codes), in the order sent to the voice
    let played = 0; // pieces that started playing
    let ended = 0;
    let done = true; // the answer has fully arrived
    let cut = false; // the shopper just talked over Kaido
    let carry = ""; // the shopper's words from a turn cut before Kaido said anything: they lead the next one
    let at = 0; // when the queued audio runs out, in AudioContext time
    let sources: AudioBufferSourceNode[] = [];
    let chain: Promise<unknown> = Promise.resolve(); // playback order
    let t = { end: 0, heard: 0, tok: 0 };
    let idle: ReturnType<typeof setTimeout> | undefined;
    // The room: the last few seconds of frame levels, its usual level, whether it's loud, and the level when a sound began.
    const recent: number[] = [];
    let room = -120, loud = false, roomAtStart = -120, drops = 0;
    const peak = () => Math.max(...recent.slice(-8));

    const go = (p: Phase) => {
      state = p;
      setPhase(p);
      if (p !== "listening") setPills([]);
      vad?.setOptions(p === "talking" ? OVER : loud ? STRICT : CALM);
      clearTimeout(idle);
      if (p === "listening") idle = setTimeout(() => pause("Paused. Tap to keep talking."), IDLE);
    };
    // Stops listening and closes the mic (the browser's mic light goes off) until the shopper taps.
    const pause = (why: string) => {
      flush();
      next();
      carry = "";
      setGuide(null);
      setLine(why);
      go("paused");
      vad?.pause();
    };
    wake.current = async () => {
      if (state !== "paused" || !vad) return;
      setLine("");
      await vad.start().catch(() => {}); // a mic refused this time throws here; checked below
      if (vad.errored || !stream?.active) return fail(MIC);
      go("listening");
    };
    const fail = (why: string) => {
      if (dead) return;
      note({ k: "error", why });
      setLine(why);
      go("error");
    };
    const next = () => {
      abort.abort();
      abort = new AbortController();
      chain = Promise.resolve();
      return ++turn;
    };

    let answer = ""; // the whole answer, for its follow-ups
    let marker: string | null = null; // the answer's card question ([ask:games]): its card shows with the question
    // The screen follows the voice: a laptop's card shows when the sentence naming it starts, the question's card when
    // the question starts (the answer's last piece), not during the sentence before it.
    const show = (n: number) => {
      const c = cardIds(said.slice(0, n + 1).join(" "));
      if (c.length) setCards(c);
      if (marker && done && played === said.length) setGuide(marker);
    };
    const finish = () => {
      flush();
      if (asked) live.current.push(asked, { content: plainCodes(said.join(" ")) });
      asked = "";
      // The shopper said goodbye: Kaido has said its own, now it stops.
      if (/\[end\]/.test(answer)) return pause("Bye for now. Tap when you want to talk again.");
      setPills(followUps(answer));
      go("listening");
    };
    const over = (id: number) => id === turn && ++ended === said.length && done && finish();
    // The first sound of an answer: how long each stage took.
    const clock = (ms: number) => {
      const now = performance.now();
      const x = { stt: t.heard - t.end, llm: t.tok - t.heard, tts: now - t.tok, gen: ms, total: now - t.end };
      setTimings((xs) => [x, ...xs].slice(0, 6));
      note({ k: "timing", ...(Object.fromEntries(Object.entries(x).map(([k, v]) => [k, Math.round(v)])) as typeof x) });
    };
    // Piece n starts playing: its words on screen, and its cards.
    const starts = (id: number, n: number) => {
      if (id !== turn) return;
      played = Math.max(played, n + 1);
      setLine(speakable(said[n] ?? ""));
      show(n);
      if (state !== "talking") go("talking");
    };
    // No voice for piece n: it shows as text and counts as said. `failed`: Groq refused (its rate limit, the network);
    // otherwise the Groq voice is switched off (no sound at all, owner 2026-12-02).
    const unsaid = (id: number, n: number, failed = true) => {
      if (id !== turn) return;
      if (failed) note({ k: "error", why: "voice" });
      played = Math.max(played, n + 1);
      setLine(said.slice(0, n + 1).map(speakable).join(" "));
      show(n);
      over(id);
    };
    const play = (id: number, n: number, b: AudioBuffer, ms: number) => {
      const src = ac.createBufferSource();
      src.buffer = b;
      src.connect(gain);
      const when = Math.max(ac.currentTime + 0.02, at);
      at = when + b.duration;
      src.start(when);
      sources.push(src);
      if (n === 0) clock(ms);
      setTimeout(() => starts(id, n), Math.max(0, (when - ac.currentTime) * 1000));
      src.onended = () => {
        sources = sources.filter((s) => s !== src);
        over(id);
      };
    };
    // Every piece is requested at once (they overlap) and played in order.
    const say = (id: number, raw: string) => {
      for (const piece of fit(raw)) {
        const text = speakable(piece);
        if (!text) continue;
        const n = said.push(piece) - 1;
        // Groq voice off (the admin's switch): no sound, the answer shows as text. Nothing spends Groq's voice quota.
        if (!live.current.groq) {
          chain = chain.then(() => unsaid(id, n, false));
          continue;
        }
        const t0 = performance.now();
        const got = fetch("/api/voice/say", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }), signal: abort.signal })
          .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
          .then((b) => ac.decodeAudioData(b))
          .then((b) => [b, performance.now() - t0] as const);
        got.catch(() => {}); // handled below, in order
        chain = chain.then(() => got).then(
          ([b, ms]) => id === turn && play(id, n, b, ms),
          () => unsaid(id, n),
        );
      }
    };
    // A line of Kaido's own, without the model.
    const own = (text: string) => {
      const id = next();
      asked = answer = "";
      marker = null;
      setGuide(null);
      said = [];
      played = ended = 0;
      done = true;
      t = { end: performance.now(), heard: performance.now(), tok: performance.now() };
      say(id, text);
    };
    const interrupt = () => {
      sources.forEach((s) => ((s.onended = null), s.stop()));
      sources = [];
      at = 0;
      gain.gain.cancelScheduledValues(ac.currentTime);
      gain.gain.value = 1;
      // What was actually heard stays in the history, marked. Cut before its first word, the reply leaves no trace, but the
      // shopper's words do: they go in front of what they say or tap next ("Gaming." then "Up to 2,000 ₾").
      if (asked && played) live.current.push(asked, { content: plainCodes(said.slice(0, played).join(" ")), stopped: true });
      else if (asked) carry = asked;
      asked = "";
      cut = true;
      note({ k: "cut" });
      next();
      go("listening");
    };

    // keep: the cards on screen stay (a Compare turn talks about the two already shown).
    const reply = async (words: string, keep = false) => {
      const id = turn;
      const text = carry ? `${carry.replace(/[.!?]*$/, ".")} ${words}` : words;
      carry = "";
      asked = text;
      said = [];
      played = ended = 0;
      done = false;
      setLine(words);
      if (!keep) {
        setCards([]);
        setCompare(null);
        setTop(null);
      }
      setPills([]);
      setGuide(null);
      answer = "";
      marker = null;
      let acc = "",
        buf = "";
      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            // The server takes at most 19 messages, user first: the last 18 of the history, then this.
            messages: [...live.current.msgs.slice(-18).map(({ role, content }) => ({ role, content })), { role: "user", content: text.slice(0, 500) }],
            context: live.current.ctx,
            ...live.current.ids(), // logged like a text turn, flagged voice
            voice: true,
          }),
          signal: abort.signal,
        });
        if (!res.ok || !res.body) throw res.status;
        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
        for (;;) {
          const { done: end, value } = await reader.read();
          if (end || id !== turn) break;
          t.tok ||= performance.now();
          answer = acc += value;
          const [whole, rest] = sentences((buf += value));
          buf = rest;
          whole.forEach((s) => say(id, s));
          const g = askOf(acc);
          if (isCard(g)) marker = g;
        }
        if (id !== turn) return;
        say(id, buf);
      } catch (e) {
        if (id !== turn) return;
        note({ k: "error", why: String(e) });
        return own(e === 429 ? "Too many questions at once. Give me a minute." : "Sorry, something broke on my side. Try again in a moment.");
      }
      done = true;
      show(played - 1); // the question may already be playing
      if (!said.length) go("listening");
      else if (ended === said.length) finish();
    };

    const hear = async (id: number, clip: Float32Array) => {
      try {
        const res = await fetch("/api/voice/hear", { method: "POST", headers: { "content-type": "audio/wav" }, body: wav(clip), signal: abort.signal });
        if (!res.ok) throw res.status;
        const { text } = (await res.json()) as { text: string };
        if (id !== turn) return;
        t.heard = performance.now();
        note({ k: "heard", text });
        const wasCut = cut;
        cut = false;
        // Nothing in it: right after an interruption that's a question for the shopper, otherwise just noise.
        if (!/[a-z]{2}/i.test(text)) return wasCut ? own(AGAIN) : go("listening");
        reply(text);
      } catch (e) {
        if (id !== turn) return;
        own(e === 429 ? "Too many questions at once. Give me a minute." : "Sorry, I couldn't hear that. Try again in a moment.");
      }
    };

    // Typed or tapped while in voice mode (a card's "Ask about this one").
    ask.current = (text, keep) => {
      if (state === "loading" || state === "error" || state === "paused") return;
      note({ k: "tap", text });
      if (state === "talking" || state === "thinking") interrupt();
      cut = false;
      next();
      t = { end: performance.now(), heard: performance.now(), tok: 0 };
      go("thinking");
      reply(text, keep);
    };

    // The orb follows the mic; a resumed mic is a new stream.
    const open = async () => {
      stream = await navigator.mediaDevices.getUserMedia({ audio: AUDIO });
      const mi = ac.createAnalyser();
      mi.fftSize = 1024;
      mi.smoothingTimeConstant = 0.55;
      ac.createMediaStreamSource(stream).connect(mi);
      setMic(new AnalyserLevels(mi));
      return stream;
    };
    const start = async () => {
      if (dead || !vad) return;
      await vad.start(); // a refused mic doesn't throw: it sets `errored`
      if (dead) return;
      if (vad.errored || !stream) return fail(MIC);
      go("listening");
      own(live.current.msgs.length ? "Go ahead, I'm listening." : "Hi! What kind of laptop are you looking for?");
    };

    import("@ricky0123/vad-web")
      .then(({ MicVAD }) =>
        MicVAD.new({
          model: "v5",
          audioContext: ac,
          baseAssetPath: VAD,
          onnxWASMBasePath: ORT,
          startOnLoad: false,
          getStream: open,
          resumeStream: open,
          pauseStream: async (s: MediaStream) => s.getTracks().forEach((tr) => tr.stop()),
          redemptionMs: SILENCE,
          minSpeechMs: 250,
          preSpeechPadMs: 300,
          ...LISTEN,
          // First sound while Kaido talks: duck at once; real speech: stop; a cough: back to full.
          onFrameProcessed: (_p, frame) => {
            recent.push(frameDb(frame));
            if (recent.length > ROOM_FRAMES) recent.shift();
            if (recent.length % 16) return;
            room = roomDb(recent);
            if (room >= LOUD !== loud) {
              loud = room >= LOUD;
              if (state === "listening") vad?.setOptions(loud ? STRICT : CALM);
            }
          },
          onSpeechStart: () => {
            roomAtStart = room;
            clearTimeout(idle);
            if (state === "talking") gain.gain.setTargetAtTime(0.25, ac.currentTime, 0.03);
          },
          onVADMisfire: () => {
            gain.gain.setTargetAtTime(1, ac.currentTime, 0.05);
            if (state === "listening") go("listening"); // the quiet minute starts over
          },
          onSpeechRealStart: () => {
            // Music or a TV doesn't talk over Kaido: only a voice clearly louder than the room interrupts.
            if (peak() < roomAtStart + MARGIN) return;
            if (state === "talking" || state === "thinking") interrupt();
          },
          onSpeechEnd: (clip: Float32Array) => {
            if (dead || state === "loading" || state === "error" || state === "paused") return;
            const db = clipDb(clip);
            if (db < roomAtStart + MARGIN) {
              // Not clearly louder than the room: someone else, a TV, music. Never sent to Whisper.
              note({ k: "drop", db: Math.round(db), room: Math.round(roomAtStart) });
              gain.gain.setTargetAtTime(1, ac.currentTime, 0.05);
              if (state !== "listening") return;
              go("listening"); // the quiet minute starts over
              if (++drops >= 3) setLine(NOISY);
              return;
            }
            drops = 0;
            const id = next();
            t = { end: performance.now(), heard: 0, tok: 0 };
            go("thinking");
            hear(id, clip);
          },
        }),
      )
      .then((v) => {
        if (dead) return v.destroy();
        vad = v;
        start();
      })
      .catch(() => fail("The voice couldn't start on this device. You can type instead."));

    return () => {
      dead = true;
      clearTimeout(idle);
      turn++;
      abort.abort();
      vad?.destroy();
      stream?.getTracks().forEach((tr) => tr.stop());
      ac.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- set up once; `demo` never changes
  }, []);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, [onClose]);

  const caption = phase === "loading" ? "Getting the voice ready" : phase === "listening" && !line ? "I'm listening" : line;
  const busy = !!guide || cards.length > 0 || !!compare; // cards on screen: the orb steps back
  const front = top ?? cards[cards.length - 1];
  const other = cards.find((c) => c !== front);
  const canSwipe = cards.length > 1 && !compare;
  const release = () => {
    if (dragX.current === null) return;
    if (Math.abs(dx) > 60 && other) setTop(other);
    dragX.current = null;
    setDx(0);
  };
  const toggleCompare = () => {
    if (compare) return setCompare(null);
    setCompare([cards[0], cards[1]]);
    ask.current(COMPARE, true); // Kaido says where each one wins while the comparison shows
  };
  const row = phase === "paused" || (!guide && (cards.length > 1 || pills.length > 0));
  // The cards' own left offsets line them up with chat bubbles; here they fill the slot.
  const slot = "[&>div]:ml-0 [&>div.pl-2]:pl-0";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Voice mode"
      // For scripts/voice-test.mjs: what the screen is in, and the session's id in the log.
      data-phase={phase}
      data-guide={guide ?? ""}
      data-cards={cards.join(",")}
      data-sid={rec.current.sid}
      onPointerDown={() => audio.current?.resume()} // Safari starts audio only from a tap
      className="fixed inset-0 z-50 flex flex-col items-center overflow-hidden bg-canvas pb-[max(16px,env(safe-area-inset-bottom))]"
    >
      <div className="flex w-full max-w-[640px] shrink-0 justify-end px-3.5 pt-3.5">
        <Circle label="Close voice mode" onClick={onClose}>
          <X size={22} strokeWidth={1.7} />
        </Circle>
      </div>

      {/* Orb, caption and the card slot sit low, close to the buttons; a tall card pushes the orb up, then scrolls. */}
      <div className={`flex min-h-0 w-full max-w-[440px] flex-1 flex-col items-center ${busy ? "justify-end" : "justify-center"}`}>
        {switcher && <div className="mb-5 shrink-0">{switcher}</div>}
        <div className="shrink-0">
          <Orb
            size={busy ? 104 : orb}
            label="Kaido AI"
            touch
            state={phase === "listening" ? "listening" : phase === "thinking" ? "thinking" : phase === "talking" ? "talking" : "idle"}
            voice={phase === "listening" ? mic : phase === "talking" ? out : null}
          />
        </div>
        <p
          aria-live="polite"
          className={`mt-4 min-h-[2.7em] max-w-[360px] shrink-0 px-5 text-center leading-snug ${busy ? "text-[17px]" : "text-[19px]"} ${phase === "talking" ? "text-ink" : phase === "error" ? "text-red-600" : "text-[#6b6b70]"}`}
        >
          {caption}
        </p>

        {busy && phase !== "paused" && (
          <div className="mt-6 min-h-0 w-full shrink overflow-y-auto px-4 [scrollbar-width:none]">
            {compare ? (
              <div className={`motion-safe:animate-in motion-safe:fade-in-0 ${slot}`}>
                <Compare ids={compare} />
              </div>
            ) : guide ? (
              <div className={`motion-safe:animate-in motion-safe:fade-in-0 ${slot}`}>
                {CHOICES[guide] ? (
                  <ChoiceCard
                    key={guide}
                    set={CHOICES[guide]}
                    onPick={(say, set) => {
                      setBrief((b) => ({ ...b, ...set }));
                      ask.current(say);
                    }}
                  />
                ) : guide === "use" ? (
                  <UseTiles
                    look="photos"
                    onPick={(u) => {
                      setBrief((b) => ({ ...b, use: u.k }));
                      ask.current(u.label);
                    }}
                  />
                ) : (
                  <BudgetCard
                    gaming={!!brief.games || brief.use === "game" || brief.use === "media"}
                    onDone={(v) => {
                      setBrief((b) => ({ ...b, budget: v }));
                      ask.current(`Up to ${money(v)}`);
                    }}
                  />
                )}
              </div>
            ) : (
              // The stack: the laptop being talked about on top, the other peeking behind; swipe either way to switch.
              <div
                className={`grid pt-[18px] select-none ${canSwipe ? "touch-pan-y" : ""}`}
                onPointerDown={(e) => canSwipe && (dragX.current = e.clientX)}
                onPointerMove={(e) => dragX.current !== null && setDx(e.clientX - dragX.current)}
                onPointerUp={release}
                onPointerLeave={release}
                onPointerCancel={release}
              >
                {cards.map((id, k) => {
                  const on = id === front;
                  return (
                    <div
                      key={id}
                      // Behind: only the card's white edge shows, its contents fade out.
                      className={`origin-top [grid-area:1/1] [&>div>div>*]:transition-opacity [&>div>div>*]:duration-300 ${on ? "" : "[&>div>div>*]:opacity-0"} ${dx && on ? "" : "transition-transform duration-500 ease-[cubic-bezier(.2,.8,.2,1)]"}`}
                      style={{ transform: on ? `translateX(${dx}px)` : "translateY(-18px) scale(.94)", zIndex: on ? 2 : 1 }}
                    >
                      <div className={`rounded-[30px] motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-6 motion-safe:duration-500 ${on ? "shadow-[0_12px_34px_rgba(0,0,0,.08)]" : ""}`}>
                        <Rec full id={id} best={k === 0} brief={brief} other={cards.length === 2 ? cards[1 - k] : undefined} onAsk={(l: LaptopT) => ask.current(`Tell me more about the ${l.title}`)} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {row && (
        <div className="mt-6 flex w-full max-w-[440px] shrink-0 gap-2 overflow-x-auto px-4 [scrollbar-width:none] motion-safe:animate-in motion-safe:fade-in-0 [&>*]:shrink-0">
          {phase === "paused" ? (
            <button type="button" onClick={() => wake.current()} className="mx-auto inline-flex h-12 items-center gap-2 rounded-full bg-ink px-6 text-[16px] font-medium text-white transition active:scale-95">
              <Mic size={19} strokeWidth={1.8} /> Tap to talk
            </button>
          ) : (
            <>
              {cards.length > 1 && (
                <button type="button" onClick={toggleCompare} aria-pressed={!!compare} className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-4 text-[15px] font-medium transition active:scale-95">
                  <Columns2 size={17} strokeWidth={1.8} /> {compare ? "Back to the cards" : "Compare"}
                </button>
              )}
              {pills.map((p) => (
                <button key={p} type="button" onClick={() => ask.current(p, true)} className="h-11 rounded-full bg-white px-4 text-[15px] font-medium whitespace-nowrap transition active:scale-95">
                  {p}
                </button>
              ))}
            </>
          )}
        </div>
      )}

      {debug && demo === null && (
        <div className="pointer-events-none absolute top-3 left-3 max-w-[calc(100%-84px)] rounded-2xl bg-white/90 p-3 text-[12px] leading-relaxed text-[#55555a] tabular-nums">
          <div>Silero · Groq Whisper · Gemini · Groq Orpheus. Turn ends after {SILENCE} ms of quiet, then:</div>
          {timings.map((x, i) => (
            <div key={i} className={i ? "opacity-60" : "text-ink"}>
              to text {Math.round(x.stt)} · to first word {Math.round(x.llm)} · to first sound {Math.round(x.tts)} (voice {Math.round(x.gen)}) · total {Math.round(x.total)} ms
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const COMPARE = "Compare these two";

// ?demo=N: the moments of one voice turn, with the real stock (73 Acer Nitro 5, 94 MSI GF63). ponytail: dev-only
// stand-in for a recorded session; the lines are what Kaido would say, not model output.
const DEMO: { phase: Phase; line: string; cards?: number[]; pills?: string[]; guide?: string; compare?: [number, number]; brief?: Brief }[] = [
  { phase: "listening", line: "" },
  { phase: "thinking", line: "I want a gaming laptop, around two thousand lari." },
  { phase: "talking", line: "Two good fits. The Acer Nitro 5 2022 is 1,900 lari, with an RTX 3050 Ti.", cards: [73] },
  { phase: "talking", line: "The MSI GF63 is 2,200, a bit over your budget, but much lighter to carry.", cards: [73, 94] },
  { phase: "listening", line: "Do you mostly play at a desk, or carry it around?", cards: [73, 94], pills: ["At a desk", "I carry it around"] },
  { phase: "talking", line: "Side by side: the Nitro 5 costs 300 lari less, the GF63 has newer graphics and weighs less.", cards: [73, 94], compare: [73, 94] },
  { phase: "listening", line: "Happy to help. What will you mostly use it for?", guide: "use" },
  { phase: "listening", line: "Gaming it is. How much are you comfortable spending?", guide: "budget" },
  // 8 to 17: the consultation cards (specs/generated/consult-branches.md), one per branch.
  { phase: "listening", line: "Gaming, nice. Which games will you play?", guide: "games" },
  { phase: "listening", line: "What kind of work will it be for?", guide: "work" },
  { phase: "listening", line: "What will you study?", guide: "school" },
  { phase: "listening", line: "Will you carry it around, or does it stay on a desk?", guide: "carry" },
  { phase: "listening", line: "Happy to help. Who is it for?", guide: "who" },
  { phase: "listening", line: "What will you be making?", guide: "creative" },
  { phase: "listening", line: "What bothers you most about your laptop now?", guide: "now" },
  { phase: "listening", line: "Are you comfortable with like-new or used if it costs less?", guide: "condition" },
  { phase: "listening", line: "Anything special about the screen?", guide: "screen" },
  { phase: "listening", line: "Big new games usually need a bit more. A little higher, or the best at your budget?", guide: "stretch" },
  // 18 to 20: the screen, in three cards: size as real laptops (S3, locked 2026-11-30), smoothness for gamers, picture.
  { phase: "listening", line: "What screen size feels right?", guide: "size" },
  { phase: "listening", line: "How smooth should the screen be?", guide: "refresh" },
  { phase: "listening", line: "Anything special about the picture?", guide: "picture" },
  // 21 to 23: for shoppers who don't know specs (owner, 2026-12-01): a normal week, what the child plays, what matters most.
  { phase: "listening", line: "No problem. What will it do in a normal week? Pick up to three.", guide: "week" },
  { phase: "listening", line: "Good to know. Does your child play anything on it?", guide: "kid" },
  { phase: "listening", line: "Any laptop here does that well. So what matters most to you?", guide: "priority" },
];
