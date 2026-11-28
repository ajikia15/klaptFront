import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import netlify from "@netlify/vite-plugin-tanstack-start";
import path from "path";

// ponytail: the Netlify plugin only on build; in dev it boots an edge-functions server that needs Deno.
export default defineConfig(({ command }) => ({
  plugins: [tanstackStart(), ...(command === "build" ? [netlify()] : []), viteReact(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  server: {
    host: true,
  },
}));
