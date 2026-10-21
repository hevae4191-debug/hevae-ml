# HEVAE V8 — Architecture

## V8 application and data boundaries

V8 is an isolated Next.js App Router application under `v8/`. The existing V7
static site remains at the repository root and retains its own scripts and
deployment configuration.

The App Router contains route composition. Pages use public interfaces exposed
by presentation features or, when introduced in a later phase, by business
modules. Generic presentation components belong in `src/ui/`; presentation
features belong in `src/features/`; isolated business capabilities belong in
`src/modules/`; reusable code belongs in `src/shared/` only when it is genuinely
shared.

Server-only services, configuration, authorization, and data access belong
under `src/server/`. Prisma Client is generated into and accessed only through
`src/server/dal/`. It must not be imported by client components. Authorization
must be enforced on the server and must never depend only on client-side UI.

The Phase 1B Prisma schema selects MySQL but intentionally defines no models.
Prisma validation and client generation do not authorize migrations, table
creation, or business data. No business module or production authentication is
introduced by this foundation.
