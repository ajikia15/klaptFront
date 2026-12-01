// Prints the logged AI chats, then the voice sessions, as markdown, newest first (voice replays: /admin/voice).
// Run: node --experimental-strip-types --env-file=.env scripts/chats.mjs [days=7 | --since <ISO time>] > chats.md
// (reads TURSO_DATABASE_URL + TURSO_AUTH_TOKEN). --since: only what changed after that time (the kaido-ai-logs
// skill passes the last batch it processed). Owner and tester runs (scripts/voice-test.mjs) are marked TEST.
import { createClient } from "@libsql/client";
import { TESTER, transcript } from "../src/kd/voice/speech.ts";

const at = process.argv.indexOf("--since");
const since = at > 0 ? new Date(process.argv[at + 1]).toISOString() : new Date(Date.now() - Number(process.argv[2] ?? 7) * 864e5).toISOString();
const db = createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN });
const { rows } = await db.execute({ sql: "SELECT * FROM chat WHERE updatedAt > ? ORDER BY updatedAt DESC", args: [since] });

// Numbers first: providers, flags, time to first text (real chats only).
const turns = rows.flatMap((r) => (JSON.parse(r.meta).some((m) => m.did === TESTER) ? [] : JSON.parse(r.meta)));
const count = (xs) => Object.entries(xs.reduce((o, x) => ((o[x] = (o[x] ?? 0) + 1), o), {})).map(([k, n]) => `${k} ${n}`).join(", ") || "none";
const firsts = turns.map((t) => t.first).filter(Number.isFinite).sort((a, b) => a - b);
console.log(`# ${rows.length} chats since ${since.slice(0, 16)} (${turns.length} answers outside tests)\n`);
console.log(`- answered by: ${count(turns.map((t) => t.via ?? t.mode))}`);
console.log(`- flags: ${count(turns.flatMap((t) => t.flags))}`);
console.log(`- first text: median ${firsts[firsts.length >> 1] ?? "-"} ms, slowest ${firsts.at(-1) ?? "-"} ms\n`);
for (const r of rows) {
  const meta = JSON.parse(r.meta);
  const m = meta.at(-1) ?? {};
  console.log(`## ${r.updatedAt.slice(0, 16)} · ${r.page || "no page"} · ${m.mode}${m.via ? `/${m.via}` : ""}${m.did === TESTER ? " · TEST" : m.did ? ` · device ${m.did.slice(0, 4)}` : ""}`);
  const flags = [...new Set(meta.flatMap((t) => t.flags))];
  if (flags.length) console.log(`flags: ${flags.join(", ")}`);
  for (const t of JSON.parse(r.messages)) console.log(`\n**${t.role === "user" ? "User" : "AI"}:** ${t.content}`);
  console.log("\n---\n");
}

// Whole sessions, for any session with a line after `since`.
const voice = (await db.execute({ sql: "SELECT sid, at, did, ev FROM voice_log WHERE sid IN (SELECT sid FROM voice_log WHERE at > ?) ORDER BY rowid", args: [since] })).rows;
const sessions = Map.groupBy(voice, (r) => r.sid);
console.log(`# ${sessions.size} voice sessions since ${since.slice(0, 16)}\n`);
for (const rows of [...sessions.values()].reverse()) {
  const did = rows.find((r) => r.did)?.did;
  console.log(`## ${rows[0].at.slice(0, 16)} · voice · ${rows[0].sid.slice(0, 8)}${did === TESTER ? " · TEST" : did ? ` · device ${did.slice(0, 4)}` : ""}\n`);
  const ev = rows.flatMap((r) => JSON.parse(r.ev)).sort((a, b) => a.t - b.t);
  for (const l of transcript(ev)) console.log(`- ${l.at} ${l.who ? `**${l.who}:** ` : ""}${l.text}`);
  console.log("\n---\n");
}
