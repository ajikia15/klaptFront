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

// The conversation and its one running turn. History lives here only: a reload forgets it. Each turn is saved
// anonymously for 30 days under `cid`, a random id per conversation (a new chat is a new id).
export function useConversation() {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<number | null>(null);
  const cid = useRef("");
  const abort = useRef<AbortController | null>(null);
  const era = useRef(0); // bumped by reset: a turn still settling from the old chat leaves the new one alone

  const turns = msgs.filter((m) => m.role === "user").length;
  const capped = turns >= TURNS && !busy;

  useEffect(() => () => abort.current?.abort(), []);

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
    setMsgs([]);
    setErr(null);
    setBusy(false);
  };

  return { msgs, busy, err, turns, capped, ask, push, rate, stop, reset };
}
