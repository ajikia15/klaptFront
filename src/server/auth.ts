import { createServerFn } from "@tanstack/react-start";
import { currentUser, endSession } from "./session.server";

// Used by the root route's beforeLoad, so every route gets `context.user`.
export const getCurrentUser = createServerFn({ method: "GET" }).handler(() => currentUser());

// Sign-in is Google only: /api/auth/google -> ./routes/api/auth/google/callback.ts.
export const signOut = createServerFn({ method: "POST" }).handler(() => {
  endSession();
  return null;
});
