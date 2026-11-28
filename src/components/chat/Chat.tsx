import { Link, useRouterState } from "@tanstack/react-router";
import { MessageCircle } from "lucide-react";

// The floating launcher for Kaido AI. The chat itself is the /ask page (one chat on the site, not a second sheet).
// Hidden where the page already has its own door: home (the Kaido AI card), a laptop page ("Ask about this laptop")
// and /ask itself.
export default function Chat() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  if (path === "/" || path.startsWith("/ask") || path.startsWith("/laptop/")) return null;
  return (
    <Link
      to="/ask"
      className="fixed right-4 bottom-[max(16px,env(safe-area-inset-bottom))] z-40 flex items-center gap-2 rounded-full bg-ink px-4 py-3 text-sm font-medium text-white shadow-lg"
    >
      <MessageCircle size={18} /> Ask AI
    </Link>
  );
}
