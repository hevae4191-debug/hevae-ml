# HEVAE V8 — Configuration

## Runtime

Use Node.js 24. The expected version is recorded in `.node-version` and the
package engine constraint.

## Local environment variables

Create `v8/.env.local` from the illustrative `v8/.env.example` values and
replace them with unique local-only credentials. The example is safe to track;
`.env.local` and other `.env.*` files are ignored by Git. Never use these
development credentials outside a local environment.

`DATABASE_URL` is used by Prisma CLI and server-side application code.
`MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_ROOT_PASSWORD`, and
`MYSQL_HOST_PORT` configure the local MySQL Compose service. Keep the username,
password, database name, host, and port in `DATABASE_URL` consistent with the
Compose values.

Next.js loads environment files from the V8 project root. Prisma CLI does not
rely on that behavior: `prisma.config.ts` explicitly calls `loadEnvConfig` from
`@next/env` with the V8 project root before reading `DATABASE_URL` through
Prisma's `env()` helper. Environment variables already provided by the
invoking process take precedence. The server validator reports configuration
errors without including variable values.

Compose does not implicitly load `.env.local`; provide it explicitly:

```powershell
docker compose --env-file .\v8\.env.local -f .\docker-compose.v8.yml config --quiet
```

MySQL is published only on `127.0.0.1` and persists in the dedicated
`hevae_v8_mysql_data` volume. Configuration validation does not start
containers.

CI should provide a synthetic, non-production `DATABASE_URL` through the job
environment. Prisma schema validation and client generation must not require
an active MySQL server. Never print the connection URL in CI logs.
