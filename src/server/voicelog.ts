// The admin's view of the voice log (routes/api/voice.log.ts): the latest sessions, and one session's lines.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAdmin } from "./session.server";
import { all, one } from "./db.server";
import type { Ev } from "@/kd/voice/speech";
import { setVoiceOn, voiceOn } from "./voice.server";

// The voice switch: anyone may ask whether voice is on (the Voice button shows only then); only the admin flips it.
export const getVoiceOn = createServerFn({ method: "GET" }).handler(() => voiceOn());
export const toggleVoice = createServerFn({ method: "POST" })
  .validator(z.object({ on: z.boolean() }))
  .handler(async ({ data }) => {
    await requireAdmin();
    return setVoiceOn(data.on);
  });

// ponytail: the latest 100, no paging; add paging when 30 days hold more than that.
export const listVoice = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  const rows = await all(
    `SELECT sid, MIN(at) AS start, MAX(at) AS last, MAX(did) AS did,
       SUM((SELECT COUNT(*) FROM json_each(ev) WHERE json_extract(value, '$.k') IN ('heard', 'tap'))) AS turns
     FROM voice_log GROUP BY sid ORDER BY last DESC LIMIT 100`,
  );
  return rows.map((r) => ({ sid: String(r.sid), start: String(r.start), last: String(r.last), did: r.did ? String(r.did) : "", turns: Number(r.turns) }));
});

export const getVoice = createServerFn({ method: "GET" })
  .validator(z.object({ sid: z.string().uuid() }))
  .handler(async ({ data }) => {
    await requireAdmin();
    const rows = await all(`SELECT at, cid, ev FROM voice_log WHERE sid = ? ORDER BY rowid`, data.sid);
    const cid = rows.find((r) => r.cid)?.cid as string | undefined;
    const chat = cid ? await one(`SELECT messages FROM chat WHERE id = ?`, cid) : undefined;
    return {
      start: rows[0] ? String(rows[0].at) : "",
      ev: rows.flatMap((r) => JSON.parse(String(r.ev)) as Ev[]).sort((a, b) => a.t - b.t), // keepalive posts can land out of order
      // The chat behind it: the answers as written, with their card codes.
      messages: chat ? (JSON.parse(String(chat.messages)) as { role: string; content: string }[]) : [],
    };
  });
