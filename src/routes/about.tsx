import { createFileRoute } from "@tanstack/react-router";
import { About } from "@/kd/InfoScreens";

export const Route = createFileRoute("/about")({ component: About });
