import { createFileRoute } from "@tanstack/react-router";
import ProductScreen from "@/kd/ProductScreen";
import { laptopQ } from "@/kd/data";

export const Route = createFileRoute("/laptop/$laptopId")({
  component: ProductScreen,
  // A missing laptop renders the page's own "isn't listed any more" line.
  loader: ({ context, params }) => context.queryClient.ensureQueryData(laptopQ(Number(params.laptopId))).catch(() => null),
});
