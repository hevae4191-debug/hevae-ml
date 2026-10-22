# HEVAE V8 — Development

Run commands from the repository root unless stated otherwise. V8 is a
separate npm project; its dependencies and lockfile are under `v8/`.

```powershell
npm ci --prefix .\v8
npm run v8:dev
npm run v8:format:check
npm run v8:lint
npm run v8:typecheck
npm run v8:test
npm run v8:db:validate
npm run v8:db:generate
npm run v8:build
```

The one-time, operator-only first-administrator procedure and its recovery
limitations are documented in [FIRST-ADMIN.md](./FIRST-ADMIN.md). Do not run it
as part of application startup or deployment.

The first lockfile is created once from the V8 manifest with:

```powershell
npm --prefix .\v8 install --package-lock-only --ignore-scripts
```

After that initial lockfile has been committed to the working branch,
reproducible installs use `npm ci --prefix .\v8`.

The root `dev`, `build`, `check`, and `preview` scripts remain the V7 commands.
Use the V8-prefixed root scripts for this application. Database validation and
client generation use the local `v8/.env.local` through the explicit
`@next/env` loading in `v8/prisma.config.ts`. These commands do not connect to
MySQL, run migrations, create tables, or start containers.

The Prisma schema intentionally has no business models. Do not add placeholder
models to satisfy validation or generation. If either Prisma command rejects
the empty schema, stop and diagnose before considering any schema workaround.

To validate the Compose configuration without starting a service:

```powershell
docker compose --env-file .\v8\.env.local -f .\docker-compose.v8.yml config --quiet
```

Vitest unit tests cover pure server-environment validation without importing
server-only runtime modules. Playwright E2E tests exercise only the temporary
foundation page and do not require MySQL, real data, or authentication. Build
V8 before running E2E tests; Playwright starts the built application.

ESLint uses flat configurations from ESLint, typescript-eslint, React, and
React Hooks. It does not load `eslint-config-next` or `@next/eslint-plugin-next`.
Consequently, ESLint does not check Next.js-specific rules such as
`@next/next/no-img-element`, `@next/next/no-html-link-for-pages`,
`@next/next/no-head-element`, `@next/next/no-document-import-in-page`,
`@next/next/no-script-component-in-head`, or `@next/next/no-page-custom-font`.
TypeScript checks types, the Next.js build checks framework compilation, and
the Playwright suite checks the rendered foundation page; none of these
replaces the full set of Next.js ESLint rules.

On Windows, install Chromium (without Linux system dependencies) and run the
E2E suite with:

```powershell
npm --prefix .\v8 exec -- playwright install chromium
npm run v8:e2e
```

Playwright officially supports Windows 11+, Windows Server 2019+, and WSL. If
the local Windows version does not meet those requirements, validate E2E in
the Ubuntu GitHub Actions job instead. That job installs Chromium and its
system dependencies with `playwright install --with-deps chromium`.

GitHub Actions runs V8 checks on Node 24 and V7 regression checks in a separate
Node 22 job. The V7 build runs only in the clean CI checkout because it
reconstructs `dist`. Neither job uses production secrets, starts a database,
runs migrations, changes Supabase, or deploys.

Before considering a local environment example trackable, verify the Git
ignore rules from the repository root:

```powershell
git check-ignore -v .\v8\.env.example
git check-ignore -v .\v8\.env.local
```

The example should not be ignored (no output and exit code 1); a local
`.env.local` should match an ignore rule.
