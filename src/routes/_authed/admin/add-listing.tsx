import { createFileRoute } from "@tanstack/react-router";
import ListingForm from "@/pages/admin/ListingForm";

export const Route = createFileRoute("/_authed/admin/add-listing")({ component: () => <ListingForm /> });
