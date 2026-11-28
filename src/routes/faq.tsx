import { createFileRoute } from "@tanstack/react-router";
import { Faq } from "@/kd/InfoScreens";

export const Route = createFileRoute("/faq")({ component: Faq });
