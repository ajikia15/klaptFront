import { createFileRoute } from "@tanstack/react-router";
import AdminListings from "@/pages/admin/AdminListings";

export const Route = createFileRoute("/_authed/admin/listings")({ component: AdminListings });
