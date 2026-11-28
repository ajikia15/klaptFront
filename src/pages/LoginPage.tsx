import { useSearch } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";

export default function LoginPage() {
  const { error } = useSearch({ from: "/login" });
  return (
    <div className="container mx-auto max-w-sm px-4 py-24 text-center">
      <h1 className="mb-3 text-3xl font-bold text-white">Sign in to Kaido</h1>
      <p className="mb-8 text-neutral-400">Sign in to save your favorite laptops.</p>
      {error === "google" && (
        <p role="alert" className="mb-6 rounded-lg border border-red-700/40 bg-red-900/20 p-3 text-sm text-red-300">
          Google sign-in failed. Please try again.
        </p>
      )}
      {/* Plain <a>: /api/auth/google is a server route that redirects to Google. */}
      <Button asChild size="lg" className="w-full font-semibold">
        <a href="/api/auth/google">Continue with Google</a>
      </Button>
    </div>
  );
}
