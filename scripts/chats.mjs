// Prints the logged AI chats as markdown, newest first (no admin page yet).
// Run: node scripts/chats.mjs [days=7] > chats.md   (DB_PATH picks the database, default db.sqlite)
import { DatabaseSync } from "node:sqlite";

const days = Number(process.argv[2] ?? 7);
const db = new DatabaseSync(process.env.DB_PATH ?? "db.sqlite", { readOnly: true });
const since = new Date(Date.now() - days * 864e5).toISOString();
const rows = db.prepare("SELECT * FROM chat WHERE updatedAt >= ? ORDER BY updatedAt DESC").all(since);

console.log(`# ${rows.length} chats, last ${days} days\n`);
for (const r of rows) {
  const meta = JSON.parse(r.meta);
  const m = meta.at(-1) ?? {};
  console.log(`## ${r.updatedAt.slice(0, 16)} · ${r.page || "no page"} · ${m.mode}${m.via ? `/${m.via}` : ""}${m.did ? ` · device ${m.did.slice(0, 4)}` : ""}`);
  const flags = [...new Set(meta.flatMap((t) => t.flags))];
  if (flags.length) console.log(`flags: ${flags.join(", ")}`);
  for (const t of JSON.parse(r.messages)) console.log(`\n**${t.role === "user" ? "User" : "AI"}:** ${t.content}`);
  console.log("\n---\n");
}
