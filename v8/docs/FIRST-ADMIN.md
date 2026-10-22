# HEVAE V8 — First administrator provisioning

This operator-only procedure is separate from the application server. It uses
Better Auth's supported `auth.api.signUpEmail` server API in a dedicated CLI
instance; it does not add an HTTP sign-up route. The normal application
configuration continues to set `disableSignUp: true`.

Run it only after the first-admin operating decision has been approved and the
operator has verified that the loaded environment points to the intended
database:

```powershell
npm --prefix .\v8 run provision:first-admin -- --confirm-first-admin
```

The command loads environment configuration through `@next/env`, requires an
interactive terminal, and asks for the administrator name, email, and password.
Password input is hidden and requested twice. Never put a password in command
arguments, environment-variable values shown in a terminal, or logs.

The CLI obtains a MariaDB named lock before checking for existing
`StaffProfile` records with role `admin` and an existing Better Auth email.
The lock serializes runs of this procedure. Any other administrative process
that could create an admin must use the same lock; direct database writes do
not participate in this protection.

Better Auth creates the `AuthUser` and credential account through its API,
using its password handling and an adapter transaction. Automatic sign-in is
disabled for this API call, and Better Auth logging is disabled for the CLI.
Afterward, one Prisma transaction creates the
business `User`, active admin `StaffProfile`, explicit `AuthIdentityLink`, and
system `AuditEvent`. The audit contains the business subject, link action, and
both identity IDs, but no authentication secrets.

Better Auth creation and the later business transaction are not atomic
together. If Better Auth succeeds but the business transaction fails, the
authentication identity may remain without a business profile, identity link,
or business privilege. A new attempt with that email can be blocked because
the authentication address is already in use. Recovery is manual: inspect
both authentication and business records, then follow a separately approved
recovery procedure. Never delete or merge identities automatically. A failed
or ambiguous lock release also requires checking both databases before
retrying.

The test suite uses mocks and does not prove MariaDB transaction or named-lock
behavior. The CLI has not been run as part of its implementation or unit-test
validation.
