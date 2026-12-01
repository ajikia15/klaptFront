// Anonymous chat log for improving the assistant (Liberta's log.ts): every turn, kept 30 days. No IP, user
// agent, cookie or user id; emails and phones masked. Never throws, never prints content.
// Read it with scripts/chats.mjs (no admin page yet).
import { run } from "../db.server.ts";
import { cards, mask, type Turn } from "./chat.server.ts";

export type TurnMeta = {
  n: number; // messages in the request
  mode: string; // claude-code | mock | gemini | hosted
  via?: string; // which provider answered when hosted (vertex | gemini | haiku | mock)
  first?: number; // ms to the first text
  ms: number; // ms to the end
  len: number;
  flags: string[]; // error | refusal | aborted | 429 | 503 | provider error class | retry:<class>
  in?: number;
  out?: number;
  cr?: number;
  cw?: number;
  stop?: string; // end_turn | max_tokens (cut) | refusal
  did?: string; // random browser id: a returning browser has the same one
};

const DAY = 864e5;
let swept = 0;

export async function saveTurn(cid: string, page: string, messages: Turn[], answer: string, meta: TurnMeta) {
  try {
    const now = new Date().toISOString();
    const all = answer ? [...messages, { role: "assistant" as const, content: answer }] : messages;
    const stored = JSON.stringify(all.map(({ role, content }) => ({ role, content: mask(content) })));
    const turn = JSON.stringify({ at: now, ...meta, cards: cards(answer) });
    // Turns can land out of order: the longer transcript wins, every turn's notes stay.
    await run(
      `INSERT INTO chat (id, createdAt, updatedAt, page, messages, meta) VALUES (?, ?, ?, ?, ?, json_array(json(?)))
       ON CONFLICT(id) DO UPDATE SET updatedAt = excluded.updatedAt,
         messages = CASE WHEN json_array_length(excluded.messages) >= json_array_length(messages) THEN excluded.messages ELSE messages END,
         meta = json_insert(meta, '$[#]', json(?))`,
      cid, now, now, page, stored, turn, turn,
    );
    if (Date.now() - swept > DAY) {
      swept = Date.now();
      const cut = new Date(Date.now() - 30 * DAY).toISOString();
      await run("DELETE FROM chat WHERE updatedAt < ?", cut);
      await run("DELETE FROM chat_feedback WHERE at < ?", cut);
      await run("DELETE FROM voice_log WHERE at < ?", cut);
    }
  } catch {
    // Logging never breaks the chat.
  }
}
