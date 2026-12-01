// Voice mode's session log. POST {sid, cid?, did?, ev: Ev[]} (kd/voice/speech.ts) → 204. Anonymous like the chat log:
// no IP or user id, emails and phones masked, kept 30 days. Replayed at /admin/voice; printed by scripts/chats.mjs.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { limited, mask } from "@/server/chat/chat.server";
import { run } from "@/server/db.server";

const Body = z.object({
  sid: z.string().uuid(),
  cid: z.string().uuid().optional(),
  did: z.string().uuid().optional(),
  ev: z.array(z.object({ t: z.number().int().min(0), k: z.enum(["screen", "heard", "tap", "cut", "timing", "error"]) }).passthrough()).min(1).max(300),
});

export const Route = createFileRoute("/api/voice/log")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (request.headers.get("sec-fetch-site") !== "same-origin") return new Response(null, { status: 403 });
        if (limited(`log:${request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local"}`, Date.now(), 60)) return new Response(null, { status: 429 });
        const raw = await request.text();
        if (raw.length > 64_000) return new Response(null, { status: 413 });
        const body = Body.safeParse((() => { try { return JSON.parse(raw); } catch { return null; } })());
        if (!body.success) return new Response(null, { status: 400 });
        const { sid, cid, did, ev } = body.data;
        const clean = ev.map((e) => Object.fromEntries(Object.entries(e).map(([k, v]) => [k, typeof v === "string" ? mask(v).slice(0, 500) : v])));
        await run(`INSERT INTO voice_log (sid, at, cid, did, ev) VALUES (?, ?, ?, ?, ?)`, sid, new Date().toISOString(), cid ?? null, did ?? null, JSON.stringify(clean)).catch(() => {});
        return new Response(null, { status: 204 });
      },
    },
  },
});
