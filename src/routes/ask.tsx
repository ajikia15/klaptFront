import { createFileRoute } from "@tanstack/react-router";
import AskScreen from "@/kd/AskScreen";

// ?q= asks a question on arrival (home chips, the AI card); ?l= is the laptop being asked about.
export const Route = createFileRoute("/ask")({
  component: AskScreen,
  validateSearch: (s: Record<string, unknown>): { q?: string; l?: number } => ({
    q: typeof s.q === "string" && s.q.trim() ? s.q.slice(0, 500) : undefined,
    l: Number(s.l) > 0 ? Number(s.l) : undefined,
  }),
});
