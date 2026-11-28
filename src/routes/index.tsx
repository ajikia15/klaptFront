import { createFileRoute } from "@tanstack/react-router";
import HomeScreen from "@/kd/HomeScreen";
import { allQ } from "@/kd/data";

export const Route = createFileRoute("/")({
  component: HomeScreen,
  loader: ({ context }) => context.queryClient.ensureQueryData(allQ),
});
