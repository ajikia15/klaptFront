import { createFileRoute, redirect } from "@tanstack/react-router";

// Pathless guard: everything under src/routes/_authed/admin/ is admin-only.
export const Route = createFileRoute("/_authed/admin")({
  beforeLoad: ({ context }) => {
    if (!context.user?.admin) throw redirect({ to: "/" });
  },
});
