# DG Peaks Laptop Marketplace

A full-stack laptop marketplace application currently in development for a private business. It is a single TanStack Start app (server-rendered React + server functions + SQLite), featuring complex search functionality, Google sign-in, and a comprehensive admin system.

## Running locally

Requires Node 22.13+ (uses the built-in `node:sqlite`).

```bash
npm install
cp .env.example .env   # fill in what you need
npm run dev            # http://localhost:5173
npm run build          # production build into dist/
npm start              # serve the build (srvx, reads PORT and .env)
npm run typecheck
```

## Deploying

The build is one Node server (pages, server functions and `/api/auth/*` routes). On Render (or any Node host):

- Build command: `npm install && npm run build`
- Start command: `npm start` (listens on `PORT`)
- Environment: `SESSION_SECRET` (required in production), `DB_PATH`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`, `ADMIN_EMAILS`, `VITE_IMGBB_API_KEY` (needed at build time). See `.env.example`.
- Attach a persistent disk and point `DB_PATH` at a file on it (e.g. `/var/data/db.sqlite`), otherwise the database is lost on every deploy.

## Technical Architecture

This React frontend showcases several advanced patterns and architectural decisions:

### Advanced Search & Filtering System

The application implements a sophisticated search interface with real-time filtering capabilities:

- **Type-safe URL-based filters** using TanStack Router's search parameter validation
- **Dynamic filter options** that update based on current selections to prevent dead-end searches
- **Optimized query management** with React Query for efficient data fetching and caching
- **20+ filterable attributes** including technical specs (GPU, CPU, RAM, storage), price ranges, and custom tags

The search system demonstrates complex state synchronization between URL parameters, React state, and backend APIs, with debounced inputs and pagination.

### Authentication & Authorization

Google sign-in only (`/api/auth/google`), kept in an HMAC-signed session cookie:

- **Admin = env**: emails listed in `ADMIN_EMAILS` (comma-separated, case-insensitive) are admins and post the listings; everyone else signs in only to keep favorites
- **Route guards** in `beforeLoad` (server-side redirects for protected and admin routes)

### Content Management System

Comprehensive admin dashboard including:

- **Content moderation workflows** for approving/rejecting user submissions
- **Batch operations** for efficient content administration

### Frontend Engineering Highlights

- **TanStack Start** with file-based, type-safe routing (`src/routes/`) and SSR
- **Custom React hooks** for search, authentication, and data management
- **Optimistic UI updates** for improved perceived performance
- **Responsive design** with mobile-first approach using Tailwind CSS
- **Component composition** with Radix UI primitives and custom implementations

## Tech Stack

- React 19 + TypeScript
- TanStack Start, Router & Query
- Tailwind CSS + Radix UI
- Vite build system
- i18next for internationalization (language kept in a `lng` cookie so SSR and the client agree)
- SQLite via `node:sqlite`, signed-cookie sessions, Google OAuth
