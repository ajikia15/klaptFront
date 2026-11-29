// Voice mode: full screen, the orb, one line of what's said, the laptops' cards. No models in the browser except
// Silero VAD (2 MB, hears when the shopper talks and stops). The clip goes to Groq Whisper (/api/voice/hear), the
// words to /api/chat (voice: short spoken rules, Gemini at minimal thinking), each sentence to Groq Orpheus
// (/api/voice/say) as soon as it's complete. Talking over Kaido stops it; an interruption that turns out empty gets
// "say it again". Turns join the chat's history (push), so text and voice share one conversation.
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import type { MicVAD } from "@ricky0123/vad-web";
import type { ChatCtx, Msg } from "@/components/chat/useConversation";
import type { LaptopT } from "@/interfaces/laptopT";
import Orb from "../Orb";
import { AnalyserLevels, type LevelSource } from "../orb/audio";
import { Rec } from "../AskCards";
import { Circle } from "../ui";
import { fit, followUps, plainCodes, sentences, speakable, wav } from "./speech";

// Knobs. SILENCE is the biggest single wait in a turn (the library's default is 1400 ms); too short and people
// get cut off mid-thought. ponytail: a fixed pause; Smart Turn (an open end-of-turn model) if cut-offs show up.
const SILENCE = 550;
const LISTEN = { positiveSpeechThreshold: 0.3, negativeSpeechThreshold: 0.25 };
// While Kaido talks: its own voice leaking into the mic (no echo cancellation) must not count as the shopper.
const OVER = { positiveSpeechThreshold: 0.6, negativeSpeechThreshold: 0.45 };
const AGAIN = "Sorry, I didn't catch that. Could you say it again?";
const VAD = "https://cdn.jsdelivr.net/npm/@ricky0123/vad-web@0.0.31/dist/"; // ponytail: CDN; copy into /public before launch
const ORT = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/"; // must match vad-web's onnxruntime-web

type Phase = "loading" | "listening" | "thinking" | "talking" | "error";
type Timing = { stt: number; llm: number; tts: number; gen: number; total: number };

const ids = (s: string) => [...new Set([...s.matchAll(/\[l:(\d+)[\]|]/g)].map((m) => Number(m[1])))];

type Props = { msgs: Msg[]; push: (user: string, reply: Omit<Msg, "role">) => void; ctx?: ChatCtx; onClose: () => void };

export default function VoiceMode({ msgs, push, ctx, onClose }: Props) {
  const [phase, setPhase] = useState<Phase>("loading");
  const [line, setLine] = useState("");
  const [cards, setCards] = useState<number[]>([]);
  const [pills, setPills] = useState<string[]>([]); // the model's follow-ups, to tap instead of speaking
  const [mic, setMic] = useState<LevelSource | null>(null);
  const [out, setOut] = useState<LevelSource | null>(null);
  const [timings, setTimings] = useState<Timing[]>([]);
  const [orb] = useState(() => Math.round(Math.min(300, innerWidth * 0.72, innerHeight * 0.36)));
  const debug = import.meta.env.DEV || location.search.includes("timings");
  // Latest props for the engine, which is set up once.
  const live = useRef({ msgs, push, ctx });
  live.current = { msgs, push, ctx };
  const ask = useRef<(text: string) => void>(() => {});
  const audio = useRef<AudioContext | null>(null);

  useEffect(() => {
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
    let at = 0; // when the queued audio runs out, in AudioContext time
    let sources: AudioBufferSourceNode[] = [];
    let chain: Promise<unknown> = Promise.resolve(); // playback order
    let t = { end: 0, heard: 0, tok: 0 };

    const go = (p: Phase) => {
      state = p;
      setPhase(p);
      if (p !== "listening") setPills([]);
      vad?.setOptions(p === "talking" ? OVER : LISTEN);
    };
    const fail = (why: string) => {
      if (dead) return;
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
    const finish = () => {
      if (asked) live.current.push(asked, { content: plainCodes(said.join(" ")) });
      setPills(followUps(answer));
      asked = "";
      go("listening");
    };
    const over = (id: number) => id === turn && ++ended === said.length && done && finish();
    const play = (id: number, n: number, b: AudioBuffer, ms: number) => {
      const src = ac.createBufferSource();
      src.buffer = b;
      src.connect(gain);
      const when = Math.max(ac.currentTime + 0.02, at);
      at = when + b.duration;
      src.start(when);
      sources.push(src);
      if (n === 0) {
        const now = performance.now();
        setTimings((x) => [{ stt: t.heard - t.end, llm: t.tok - t.heard, tts: now - t.tok, gen: ms, total: now - t.end }, ...x].slice(0, 6));
      }
      setTimeout(
        () => {
          if (id !== turn) return;
          played = Math.max(played, n + 1);
          setLine(speakable(said[n] ?? ""));
          if (state !== "talking") go("talking");
        },
        Math.max(0, (when - ac.currentTime) * 1000),
      );
      src.onended = () => {
        sources = sources.filter((s) => s !== src);
        over(id);
      };
    };
    // Every piece is requested at once (they overlap) and played in order. A piece that fails is skipped.
    const say = (id: number, raw: string) => {
      for (const piece of fit(raw)) {
        const text = speakable(piece);
        if (!text) continue;
        const n = said.push(piece) - 1;
        const t0 = performance.now();
        const got = fetch("/api/voice/say", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }), signal: abort.signal })
          .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
          .then((b) => ac.decodeAudioData(b))
          .then((b) => [b, performance.now() - t0] as const);
        got.catch(() => {}); // handled below, in order
        chain = chain.then(() => got).then(
          ([b, ms]) => id === turn && play(id, n, b, ms),
          () => over(id),
        );
      }
    };
    // A line of Kaido's own, without the model.
    const own = (text: string) => {
      const id = next();
      asked = answer = "";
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
      // What was actually heard stays in the history, marked; a reply cut before its first word leaves no trace.
      if (asked && played) live.current.push(asked, { content: plainCodes(said.slice(0, played).join(" ")), stopped: true });
      asked = "";
      cut = true;
      next();
      go("listening");
    };

    const reply = async (text: string) => {
      const id = turn;
      asked = text;
      said = [];
      played = ended = 0;
      done = false;
      setLine(text);
      setCards([]);
      setPills([]);
      answer = "";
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
          const c = ids(acc);
          if (c.length) setCards(c);
        }
        if (id !== turn) return;
        say(id, buf);
      } catch (e) {
        if (id !== turn) return;
        return own(e === 429 ? "Too many questions at once. Give me a minute." : "Sorry, something broke on my side. Try again in a moment.");
      }
      done = true;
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
    ask.current = (text) => {
      if (state === "loading" || state === "error") return;
      if (state === "talking" || state === "thinking") interrupt();
      cut = false;
      next();
      t = { end: performance.now(), heard: performance.now(), tok: 0 };
      go("thinking");
      reply(text);
    };

    const start = async () => {
      if (dead || !vad) return;
      try {
        await vad.start();
      } catch {
        return fail("Kaido needs the microphone for voice. Allow it in the browser, or type instead.");
      }
      if (dead || !stream) return;
      const mi = ac.createAnalyser();
      mi.fftSize = 1024;
      mi.smoothingTimeConstant = 0.55;
      ac.createMediaStreamSource(stream).connect(mi);
      setMic(new AnalyserLevels(mi));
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
          getStream: async () =>
            (stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } })),
          redemptionMs: SILENCE,
          minSpeechMs: 250,
          preSpeechPadMs: 300,
          ...LISTEN,
          // First sound while Kaido talks: duck at once; real speech: stop; a cough: back to full.
          onSpeechStart: () => {
            if (state === "talking") gain.gain.setTargetAtTime(0.25, ac.currentTime, 0.03);
          },
          onVADMisfire: () => void gain.gain.setTargetAtTime(1, ac.currentTime, 0.05),
          onSpeechRealStart: () => {
            if (state === "talking" || state === "thinking") interrupt();
          },
          onSpeechEnd: (clip: Float32Array) => {
            if (dead || state === "loading" || state === "error") return;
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
      turn++;
      abort.abort();
      vad?.destroy();
      stream?.getTracks().forEach((tr) => tr.stop());
      ac.close();
    };
  }, []);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, [onClose]);

  const caption = phase === "loading" ? "Getting the voice ready" : phase === "listening" && !line ? "I'm listening" : line;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Voice mode"
      onPointerDown={() => audio.current?.resume()} // Safari starts audio only from a tap
      className="fixed inset-0 z-50 flex flex-col items-center overflow-hidden bg-canvas pb-[max(16px,env(safe-area-inset-bottom))]"
    >
      <div className="flex w-full max-w-[640px] justify-end px-3.5 pt-3.5">
        <Circle label="Close voice mode" onClick={onClose}>
          <X size={22} strokeWidth={1.7} />
        </Circle>
      </div>
      <div className="grid min-h-0 flex-1 place-items-center">
        <Orb
          size={orb}
          label="Kaido AI"
          touch
          state={phase === "listening" ? "listening" : phase === "thinking" ? "thinking" : phase === "talking" ? "talking" : "idle"}
          voice={phase === "listening" ? mic : phase === "talking" ? out : null}
        />
      </div>
      <p
        aria-live="polite"
        className={`min-h-[4.5em] max-w-[360px] shrink-0 px-5 text-center text-[19px] leading-snug ${phase === "talking" ? "text-ink" : phase === "error" ? "text-red-600" : "text-[#6b6b70]"}`}
      >
        {caption}
      </p>
      {pills.length > 0 && (
        <div className="flex max-w-full shrink-0 justify-center gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] motion-safe:animate-in motion-safe:fade-in-0">
          {pills.map((p) => (
            <button key={p} type="button" onClick={() => ask.current(p)} className="h-10 shrink-0 rounded-full bg-white px-4 text-[14px] font-medium whitespace-nowrap transition active:scale-95">
              {p}
            </button>
          ))}
        </div>
      )}
      {cards.length > 0 && (
        <div className="mt-3 flex w-full max-w-[720px] shrink-0 gap-2.5 overflow-x-auto px-4 [scrollbar-width:none]">
          {cards.map((id, k) => (
            <Rec key={id} id={id} best={k === 0} brief={{}} other={cards.length === 2 ? cards[1 - k] : undefined} onAsk={(l: LaptopT) => ask.current(`Tell me more about the ${l.title}`)} />
          ))}
        </div>
      )}
      {debug && (
        <div className="absolute bottom-3 left-3 rounded-2xl bg-white/90 p-3 text-[12px] leading-relaxed text-[#55555a] tabular-nums">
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
