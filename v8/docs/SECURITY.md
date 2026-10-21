# HEVAE V8 — Security baseline

- Never commit credentials, tokens, private keys, or production environment
  files. Keep local `.env` and `.env.*` files out of Git; `.env.example` must
  contain no real secrets.
- Do not expose server environment variables to browser code or use the
  `NEXT_PUBLIC_` prefix for secrets.
- Keep server configuration and future data access in server-only modules.
- Future authorization checks must run on the server; hiding a control in the
  user interface is not authorization.
- The root `.dockerignore` excludes local environment files and the V8 project
  from the legacy V7 Docker build context. Do not add secrets to Docker build
  arguments, image layers, or logs.
- The Phase 1B MySQL service is local development infrastructure only. Its
  example credentials are illustrative; local credentials must be unique and
  must never be reused in production.
- MySQL is bound to the local loopback interface and stores data in a
  V8-specific named volume. Do not expose the port to other interfaces.
- Phase 1B includes no authentication, user data, business authorization
  policy, migration, or production database configuration. These require
  separate design and approval.
- Do not log environment variable values. Error messages should identify a
  missing or invalid variable without printing its value.
