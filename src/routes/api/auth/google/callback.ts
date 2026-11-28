import { createFileRoute } from "@tanstack/react-router";
import { deleteCookie, getCookie } from "@tanstack/react-start/server";
import { db } from "@/server/db.server";
import { startSession } from "@/server/session.server";

const fail = (request: Request) => Response.redirect(new URL("/login?error=google", request.url), 302);

// Step 2: Google redirects back here with ?code&state.
export const Route = createFileRoute("/api/auth/google/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const params = new URL(request.url).searchParams;
        const state = getCookie("google_oauth_state");
        deleteCookie("google_oauth_state", { path: "/api/auth/google" });
        const code = params.get("code");
        if (!code || !state || params.get("state") !== state) return fail(request);

        const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
          method: "POST",
          body: new URLSearchParams({
            code,
            client_id: process.env.GOOGLE_CLIENT_ID ?? "",
            client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
            redirect_uri: process.env.GOOGLE_CALLBACK_URL ?? new URL("/api/auth/google/callback", request.url).href,
            grant_type: "authorization_code",
          }),
        });
        if (!tokenRes.ok) return fail(request);
        const { access_token } = await tokenRes.json();
        const infoRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
          headers: { Authorization: `Bearer ${access_token}` },
        });
        if (!infoRes.ok) return fail(request);
        const info: { sub: string; email?: string; email_verified?: boolean; name?: string } = await infoRes.json();
        if (!info.email || !info.email_verified) return fail(request);

        // Find or create by email. password stays "" (column is NOT NULL in the old schema, unused now).
        let row = db.prepare(`SELECT id FROM "user" WHERE email = ? COLLATE NOCASE`).get(info.email) as { id: unknown } | undefined;
        if (!row) {
          const base = (info.name || info.email.split("@")[0]).slice(0, 30);
          let username = base;
          for (let n = 2; db.prepare(`SELECT 1 FROM "user" WHERE username = ? COLLATE NOCASE`).get(username); n++) {
            username = `${base}${n}`;
          }
          const { lastInsertRowid } = db
            .prepare(`INSERT INTO "user" (email, username, password, googleId) VALUES (?, ?, '', ?)`)
            .run(info.email, username, info.sub);
          row = { id: lastInsertRowid };
        }
        startSession(Number(row.id));
        return new Response(null, { status: 302, headers: { Location: "/" } });
      },
    },
  },
});
