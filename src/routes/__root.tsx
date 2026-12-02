/// <reference types="vite/client" />
import type { ReactNode } from "react";
import type { QueryClient } from "@tanstack/react-query";
import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRouteWithContext,
} from "@tanstack/react-router";
import { createIsomorphicFn } from "@tanstack/react-start";
import { getCookie, getRequestHeader } from "@tanstack/react-start/server";
import { I18nextProvider } from "react-i18next";
import type { User } from "@/interfaces/userT";
import { getCurrentUser } from "@/server/auth";
import i18n from "@/i18n";
import { AuthProvider } from "@/context/AuthContext";
import Chat from "@/components/chat/Chat";
import { Toaster } from "@/components/ui/sonner";
import appCss from "@/index.css?url";

const LANGS = ["en", "ka", "ru"];
// Server: "lng" cookie (written by the language detector), else Accept-Language. Client: current i18n language.
const getLang = createIsomorphicFn()
  .server(() => {
    const l = getCookie("lng") ?? getRequestHeader("accept-language")?.slice(0, 2);
    return l && LANGS.includes(l) ? l : "en";
  })
  .client(() => i18n.language);

export const Route = createRootRouteWithContext<{
  queryClient: QueryClient;
  user: User | null;
}>()({
  beforeLoad: async () => ({ user: await getCurrentUser(), lang: getLang() }),
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, interactive-widget=resizes-content" },
      { title: "Kaido" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", type: "image/svg+xml", href: "/logo-favicon.svg" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Manrope:wght@500;600;700;800&family=Montserrat:ital,wght@0,100..900;1,100..900&family=Noto+Sans+Georgian:wght@400;500;600;700;800&display=swap",
      },
      {
        // Only the glyphs the site uses; names must stay in alphabetical order. Add one here before using it.
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@24,500,1,0&icon_names=air,arrow_downward,arrow_forward,arrow_upward,brush,chat,check,chevron_left,chevron_right,compare_arrows,desktop_windows,diamond,favorite,forum,hard_drive,help,info,laptop_mac,location_on,memory,memory_alt,mic,person,savings,school,search,sports_esports,star,storefront,verified,weight,work&display=block",
      },
    ],
  }),
  shellComponent: RootDocument,
  component: RootComponent,
});

function RootDocument({ children }: { children: ReactNode }) {
  const { lang } = Route.useRouteContext();
  return (
    <html
      lang={lang}
      className="bg-canvas"
    >
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { lang } = Route.useRouteContext();
  // The server's i18n singleton is shared by concurrent requests, so each SSR render gets its own clone.
  const i18nInstance = import.meta.env.SSR ? i18n.cloneInstance({ lng: lang }) : i18n;
  return (
    <I18nextProvider i18n={i18nInstance}>
      <AuthProvider>
        <div className="min-h-screen bg-canvas font-kd text-ink antialiased">
          <main>
            <Outlet />
          </main>
          <Chat />
        </div>
      </AuthProvider>
      <Toaster />
    </I18nextProvider>
  );
}
