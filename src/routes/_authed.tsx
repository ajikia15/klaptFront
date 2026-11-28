import { createFileRoute, redirect } from "@tanstack/react-router";

// Pathless layout: everything under src/routes/_authed/ requires a logged-in user.
export const Route = createFileRoute("/_authed")({
  beforeLoad: ({ context }) => {
    if (!context.user) throw redirect({ to: "/login" });
  },
});
