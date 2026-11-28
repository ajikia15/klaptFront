import { createFileRoute } from "@tanstack/react-router";
import LaptopDetailPage from "@/pages/LaptopDetailPage";

export const Route = createFileRoute("/laptop/$laptopId")({ component: LaptopDetailPage });
