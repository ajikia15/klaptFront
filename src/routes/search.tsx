import { createFileRoute } from "@tanstack/react-router";
import ListScreen from "@/kd/ListScreen";
import { allQ, searchQ } from "@/kd/data";

const str = (v: unknown) => (v === undefined || v === "" ? undefined : String(v));

export const Route = createFileRoute("/search")({
  component: ListScreen,
  validateSearch: (s: Record<string, unknown>): { term?: string; tag?: string } => ({ term: str(s.term), tag: str(s.tag) }),
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) =>
    Promise.all([context.queryClient.ensureQueryData(allQ), context.queryClient.ensureQueryData(searchQ(deps.term, deps.tag))]),
});
