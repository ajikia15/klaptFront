import { createRouter } from "@tanstack/react-router";
import { QueryClient } from "@tanstack/react-query";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: 5 * 60 * 1000, retry: 1 } },
  });
  const router = createRouter({
    routeTree,
    context: { queryClient, user: null },
    defaultPreload: "intent",
    scrollRestoration: true,
    defaultViewTransition: true,
    // A failed render or loader shows this instead of a blank page.
    defaultErrorComponent: ({ reset }) => (
      <div className="mx-auto grid min-h-dvh max-w-[640px] place-content-center gap-4 px-6 text-center">
        <p className="text-xl font-semibold tracking-tight">Something went wrong.</p>
        <button type="button" onClick={() => (reset(), location.reload())} className="mx-auto h-11 rounded-full bg-ink px-6 text-white">
          Try again
        </button>
      </div>
    ),
  });
  setupRouterSsrQueryIntegration({ router, queryClient });
  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
