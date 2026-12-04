import { Link, useRouterState } from "@tanstack/react-router";
import { Icon } from "@/kd/ui";

// The floating launcher for the Kaido assistant. The chat itself is the /ask page (one chat on the site, not a second sheet).
// Hidden where the page already has its own door: home (the Kaido AI card), a laptop page ("Ask about this laptop")
// and /ask itself. The shop list too: every card there has its own "Ask". Never on admin pages (it covers their buttons).
export default function Chat() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  if (path === "/" || path.startsWith("/ask") || path.startsWith("/laptop/") || path.startsWith("/search") || path.startsWith("/admin")) return null;
  return (
    <Link
      to="/ask"
      className="kd-btn fixed right-4 bottom-[max(16px,env(safe-area-inset-bottom))] z-40"
    >
      <Icon name="forum" /> Ask the assistant
    </Link>
  );
}
