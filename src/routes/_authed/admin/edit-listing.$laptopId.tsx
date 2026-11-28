import { createFileRoute, notFound } from "@tanstack/react-router";
import { getLaptop } from "@/server/laptops";
import ListingForm from "@/pages/admin/ListingForm";

export const Route = createFileRoute("/_authed/admin/edit-listing/$laptopId")({
  loader: async ({ params }) => {
    const laptop = await getLaptop({ data: { id: Number(params.laptopId) } });
    if (!laptop) throw notFound();
    return laptop;
  },
  component: EditListing,
});

function EditListing() {
  const laptop = Route.useLoaderData();
  return <ListingForm key={laptop.id} laptop={laptop} />;
}
