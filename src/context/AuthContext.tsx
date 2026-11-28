import type { ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouteContext, useRouter } from "@tanstack/react-router";
import { signOut } from "@/server/auth";

// ponytail: the user lives in router context (root beforeLoad reads the session cookie),
// so this provider is a passthrough kept only because the root layout mounts it.
// Signing in is a plain link to /api/auth/google (full page navigation), so no login() here.
export const AuthProvider = ({ children }: { children: ReactNode }) => <>{children}</>;

export const useAuth = () => {
  const user = useRouteContext({ from: "__root__", select: (c) => c.user });
  const router = useRouter();
  const queryClient = useQueryClient();

  return {
    user,
    isAuthenticated: !!user,
    logout: async () => {
      await signOut();
      // Re-run the root beforeLoad so every route sees no user; favorites are per-user.
      await router.invalidate();
      await queryClient.resetQueries({ queryKey: ["favorites"] });
    },
  };
};
