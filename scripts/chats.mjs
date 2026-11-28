// Prints the logged AI chats as markdown, newest first (no admin page yet).
// Run: node scripts/chats.mjs [days=7] > chats.md   (TURSO_DATABASE_URL + TURSO_AUTH_TOKEN, else DB_PATH, default db.sqlite)
import { createClient } from "@libsql/client";

const days = Number(process.argv[2] ?? 7);
const db = createClient({ url: process.env.TURSO_DATABASE_URL ?? "file:" + (process.env.DB_PATH ?? "db.sqlite"), authToken: process.env.TURSO_AUTH_TOKEN });
const since = new Date(Date.now() - days * 864e5).toISOString();
const { rows } = await db.execute({ sql: "SELECT * FROM chat WHERE updatedAt >= ? ORDER BY updatedAt DESC", args: [since] });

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
