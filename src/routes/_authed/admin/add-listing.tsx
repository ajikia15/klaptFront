import { createFileRoute } from "@tanstack/react-router";
import ListingForm from "@/pages/admin/ListingForm";

const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);

// Search params prefill the form, e.g. from a deal marked Bought on /admin/deals.
export const Route = createFileRoute("/_authed/admin/add-listing")({
  validateSearch: (s: Record<string, unknown>): { title?: string; gpuModel?: string; shortDesc?: string } => ({
    title: str(s.title),
    gpuModel: str(s.gpuModel),
    shortDesc: str(s.shortDesc),
  }),
  component: AddListing,
});

function AddListing() {
  return <ListingForm prefill={Route.useSearch()} />;
}
