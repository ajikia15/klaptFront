import { createFileRoute } from "@tanstack/react-router";
import { setCookie } from "@tanstack/react-start/server";


// Step 1: send the browser to Google with a one-time state (CSRF guard), checked in ./google/callback.ts.
export const Route = createFileRoute("/api/auth/google")({
  server: {
    handlers: {
      GET: ({ request }) => {
        const state = crypto.randomUUID();
        setCookie("google_oauth_state", state, {
          httpOnly: true,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
          path: "/api/auth/google",
          maxAge: 600,
        });
        const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
        url.search = new URLSearchParams({
          client_id: process.env.GOOGLE_CLIENT_ID ?? "",
          redirect_uri: process.env.GOOGLE_CALLBACK_URL ?? new URL("/api/auth/google/callback", request.url).href,
          response_type: "code",
          scope: "openid email profile",
          state,
        }).toString();
        return Response.redirect(url, 302);
      },
    },
  },
});
