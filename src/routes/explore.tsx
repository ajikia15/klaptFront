import { createFileRoute } from "@tanstack/react-router";
import ExploreScreen from "@/kd/ExploreScreen";
import { allQ } from "@/kd/data";

export const Route = createFileRoute("/explore")({
  component: ExploreScreen,
  loader: ({ context }) => context.queryClient.ensureQueryData(allQ),
});
