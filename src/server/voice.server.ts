// The Groq voice switch (owner, 2026-12-01/02): Groq's voice (Orpheus) has a small free quota (100 requests a day), so
// it's off unless the admin turns it on for a demo, with the pill at the top of /ask (admin only). Off: voice mode still
// works, Kaido speaks with the browser's own voice, and /api/voice/say refuses (503). Hearing (Whisper) isn't switched.
// ponytail: cached 10 s per server instance, so a flip takes up to 10 s to reach every instance.
import { one, run } from "./db.server.ts";

let cache = { on: false, at: 0 };
export async function voiceOn() {
  if (Date.now() - cache.at > 10_000) cache = { on: (await one(`SELECT value FROM setting WHERE key = 'voice'`))?.value === "on", at: Date.now() };
  return cache.on;
}
export async function setVoiceOn(on: boolean) {
  await run(`INSERT INTO setting (key, value) VALUES ('voice', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`, on ? "on" : "off");
  cache = { on, at: Date.now() };
  return on;
}
