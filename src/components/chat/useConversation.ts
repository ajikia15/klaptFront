import { useEffect, useRef, useState } from "react";

// Ported from norchi's Liberta (app/components/liberta/useConversation.ts), minus ready answers.
// `stopped`: the reader pressed stop (or closed the chat) mid-answer; what came stays.
// `ui`: a tap-to-answer card the site shows under a scripted question, or a card it builds itself (compare).
// It never goes to the server; only role and content do.
export type Ui = { type: "use" } | { type: "budget" } | { type: "compare"; ids: [number, number] };
export type Msg = { role: "user" | "assistant"; content: string; stopped?: boolean; ui?: Ui };
export type ChatCtx = { type: "laptop"; id: number };

export const TURNS = 10; // server: chat.server.ts TURNS
export const MAX = 500;

// A random id kept in this browser so the log can tell a returning visitor; no name, IP or account behind it.
const device = () => {
  try {
    let d = localStorage.getItem("chat-device");
    if (!d) localStorage.setItem("chat-device", (d = crypto.randomUUID()));
    return d;
  } catch {
    return undefined; // private window or blocked storage: the chat works, just unlinked
  }
};

// The last conversation comes back for a day since its last message (norchi's rule), kept in this browser only, on
// any page and after a reload; "new chat" starts another. Storage blocked: every visit is new.
const SAVED = "kaido-chat";
const KEEP = 864e5;
type Saved = { cid: string; msgs: Msg[]; at: number };
const load = (): Saved | null => {
  try {
    const s = JSON.parse(localStorage.getItem(SAVED) ?? "null") as Saved | null;
    return s && Date.now() - s.at < KEEP && s.msgs?.length ? s : null;
  } catch {
    return null;
  }
};
const save = (s: Saved | null) => {
  try {
    if (s) localStorage.setItem(SAVED, JSON.stringify(s));
    else localStorage.removeItem(SAVED);
  } catch {
    /* blocked storage: nothing to save */
  }
};

// The conversation and its one running turn. History lives here and in the browser (SAVED). Each turn is saved
// anonymously for 30 days under `cid`, a random id per conversation (a new chat is a new id).
// `fresh`: opened from a door about one laptop, so the old chat stays out of it. `asking`: opened with a question,
// which joins the old chat unless that one is full. `ready`: the saved chat has been looked up (storage is read after
// mount, so the server's HTML never disagrees with the client's).
export function useConversation({ fresh = false, asking = false } = {}) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  const cid = useRef("");
  const abort = useRef<AbortController | null>(null);
  const era = useRef(0); // bumped by reset: a turn still settling from the old chat leaves the new one alone

  const turns = msgs.filter((m) => m.role === "user").length;
  const capped = turns >= TURNS && !busy;

  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    const s = fresh ? null : load();
    if (s && !(asking && s.msgs.filter((m) => m.role === "user").length >= TURNS)) {
      cid.current = s.cid;
      setMsgs(s.msgs);
    }
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Saved once a turn settles (a half-streamed answer isn't); reset clears it.
  useEffect(() => {
    if (ready && !busy && msgs.length) save({ cid: (cid.current ||= crypto.randomUUID()), msgs, at: Date.now() });
  }, [msgs, busy, ready]);

  // Resolves false when nothing came back, so the caller can give the question back.
  const ask = async (raw: string, context?: ChatCtx) => {
    const q = raw.trim().slice(0, MAX);
    if (!q || busy || capped) return true;
    const before = msgs;
    const asked: Msg[] = [...msgs, { role: "user", content: q }];
    setMsgs([...asked, { role: "assistant", content: "" }]);
    setErr(null);
    setBusy(true);
    const ac = new AbortController();
    abort.current = ac;
    const mine = era.current;
    const fill = (content: string) => era.current === mine && setMsgs([...asked, { role: "assistant", content }]);
    // Nothing came: the pair goes. Stopped with text: it stays, marked.
    const end = (content: string) => {
      if (era.current !== mine) return false;
      if (!content) setMsgs(before);
      else if (ac.signal.aborted) setMsgs([...asked, { role: "assistant", content, stopped: true }]);
      setBusy(false);
      return true;
    };
    let acc = "";
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          messages: asked.map(({ role, content }) => ({ role, content })),
          context,
          cid: (cid.current ||= crypto.randomUUID()),
          did: device(),
        }),
        signal: ac.signal,
      });
      if (!res.ok || !res.body) throw res.status;
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += dec.decode(value, { stream: true });
        fill(acc);
      }
      if (!acc) throw 0;
    } catch (e) {
      const ours = end(acc);
      if (ours && !ac.signal.aborted) setErr(typeof e === "number" ? e : 0);
      return !ours || !!acc;
    }
    end(acc);
    return true;
  };

  // A scripted turn: the user's tap and the site's own reply (the guided questions, a compare card), no model call.
  // They join the history, so the model sees the whole conversation on the next real turn.
  const push = (user: string, reply: Omit<Msg, "role">) => {
    if (busy || capped) return;
    setErr(null);
    setMsgs((m) => [...m, { role: "user", content: user }, { role: "assistant", ...reply }]);
  };

  // Thumbs on the answer at index n (its place in the messages, as the log stores it).
  const rate = (n: number, up: boolean) =>
    cid.current &&
    fetch("/api/chat/feedback", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ cid: cid.current, n, up }) }).catch(() => {});

  const stop = () => abort.current?.abort();

  const reset = () => {
    era.current++;
    abort.current?.abort();
    cid.current = "";
    save(null);
    setMsgs([]);
    setErr(null);
    setBusy(false);
  };

  // For voice mode's own requests: this chat's id, so its turns are logged with the text ones, and the browser's.
  const ids = () => ({ cid: (cid.current ||= crypto.randomUUID()), did: device() });

  return { ready, msgs, busy, err, turns, capped, ask, push, rate, stop, reset, ids };
}
