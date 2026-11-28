// Thumbs up/down on one chat answer. POST {cid, n, up}; n is the answer's index in the chat's messages.
// Anonymous like the chat log (no IP or user id); a chat id that was never logged still gets its vote.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { run } from "@/server/db.server";

const Body = z.object({ cid: z.string().uuid(), n: z.number().int().min(1).max(40), up: z.boolean() });

export const Route = createFileRoute("/api/chat/feedback")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (request.headers.get("sec-fetch-site") !== "same-origin") return new Response(null, { status: 403 });
        const body = Body.safeParse(await request.json().catch(() => null));
        if (!body.success) return new Response(null, { status: 400 });
        const { cid, n, up } = body.data;
        await run(
          `INSERT INTO chat_feedback (chatId, n, up, at) VALUES (?, ?, ?, ?) ON CONFLICT(chatId, n) DO UPDATE SET up = excluded.up, at = excluded.at`,
          cid, n, up ? 1 : 0, new Date().toISOString(),
        );
        return new Response(null, { status: 204 });
      },
    },
  },
});
