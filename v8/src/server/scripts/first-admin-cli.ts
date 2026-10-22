import 'server-only';

import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { prismaAdapter } from '@better-auth/prisma-adapter';
import { betterAuth } from 'better-auth';
import { authEnvSchema } from '../config/auth-env-schema';
import { serverEnv } from '../config/env';
import { prisma } from '../dal/prisma';
import { parseMariaDbPoolConfig } from '../dal/database-url';
import {
  FirstAdminProvisioningError,
  provisionFirstAdmin,
} from '../services/first-admin-provisioning';
import { createConnection, type Connection } from 'mariadb';

const provisioningLockName = 'hevae_v8_first_admin_provisioning';

function getFailureMessage(error: unknown): string {
  if (!(error instanceof FirstAdminProvisioningError)) {
    return 'Provisioning failed. No error details or credentials were printed.';
  }

  switch (error.code) {
    case 'CONFIRMATION_REQUIRED':
      return 'Pass --confirm-first-admin to confirm this one-time operation.';
    case 'INVALID_INPUT':
      return 'The name, email, or password does not meet the required format.';
    case 'LOCK_UNAVAILABLE':
      return 'Could not acquire the first-administrator lock; no changes were made.';
    case 'LOCK_RELEASE_FAILED':
      return 'Provisioning did not complete cleanly. Verify both databases before retrying.';
    case 'ADMIN_ALREADY_EXISTS':
      return 'A staff profile with the admin role already exists.';
    case 'AUTH_EMAIL_ALREADY_EXISTS':
      return 'This authentication email already exists; inspect and recover manually.';
    case 'AUTH_CREATION_FAILED':
      return 'Better Auth account creation failed; verify the database before retrying.';
    case 'BUSINESS_PROVISIONING_FAILED':
      return 'The Better Auth account may exist without business privileges. Do not retry with a different identity; inspect and recover manually.';
  }
}

async function acquireProvisioningLock(): Promise<() => Promise<void>> {
  let connection: Connection | undefined;
  try {
    connection = await createConnection(
      parseMariaDbPoolConfig(serverEnv.DATABASE_URL),
    );
    const result = await connection.query('SELECT GET_LOCK(?, 0) AS acquired', [
      provisioningLockName,
    ]);
    if (!Array.isArray(result) || result[0]?.acquired !== 1) {
      throw new Error('lock not acquired');
    }
  } catch {
    if (connection) {
      try {
        await connection.end();
      } catch {
        // Keep the failure sanitized; connection errors may contain configuration details.
      }
    }
    throw new FirstAdminProvisioningError('LOCK_UNAVAILABLE');
  }

  return async () => {
    let failed = false;
    try {
      const result = await connection.query(
        'SELECT RELEASE_LOCK(?) AS released',
        [provisioningLockName],
      );
      if (!Array.isArray(result) || result[0]?.released !== 1) {
        failed = true;
      }
    } catch {
      failed = true;
    }
    try {
      await connection.end();
    } catch {
      failed = true;
    }
    if (failed) {
      throw new FirstAdminProvisioningError('LOCK_RELEASE_FAILED');
    }
  };
}

async function readHidden(prompt: string): Promise<string> {
  if (!stdin.isTTY || !stdout.isTTY) {
    throw new Error('A terminal is required for hidden password input.');
  }

  stdout.write(prompt);
  stdin.setRawMode(true);
  stdin.resume();

  return new Promise((resolve, reject) => {
    let value = '';
    const finish = (error?: Error) => {
      stdin.off('data', onData);
      stdin.setRawMode(false);
      stdout.write('\n');
      if (error) {
        reject(error);
      } else {
        resolve(value);
      }
    };
    const onData = (chunk: Buffer) => {
      for (const character of chunk.toString('utf8')) {
        if (character === '\r' || character === '\n') {
          finish();
          return;
        }
        if (character === '\u0003' || character === '\u0004') {
          finish(new Error('Input cancelled.'));
          return;
        }
        if (character === '\b' || character === '\u007f') {
          value = Array.from(value).slice(0, -1).join('');
          continue;
        }
        if (character >= ' ') {
          value += character;
        }
      }
    };

    stdin.on('data', onData);
  });
}

async function promptForCredentials(): Promise<{
  name: string;
  email: string;
  password: string;
}> {
  if (!stdin.isTTY || !stdout.isTTY) {
    throw new Error('An interactive terminal is required.');
  }

  const terminal = createInterface({ input: stdin, output: stdout });
  let name: string;
  let email: string;
  try {
    name = (await terminal.question('Administrator name: ')).trim();
    email = (await terminal.question('Administrator email: ')).trim();
  } finally {
    terminal.close();
  }

  const password = await readHidden('Password (input hidden): ');
  const confirmation = await readHidden('Confirm password (input hidden): ');
  if (password !== confirmation) {
    throw new Error('The password entries did not match.');
  }

  return { name, email, password };
}

async function run(): Promise<void> {
  const parsedAuthEnv = authEnvSchema.safeParse(process.env);
  if (!parsedAuthEnv.success) {
    throw new Error('Better Auth configuration is invalid.');
  }

  const auth = betterAuth({
    database: prismaAdapter(prisma, {
      provider: 'mysql',
      transaction: true,
    }),
    secret: parsedAuthEnv.data.BETTER_AUTH_SECRET,
    baseURL: parsedAuthEnv.data.BETTER_AUTH_URL,
    trustedOrigins: [new URL(parsedAuthEnv.data.BETTER_AUTH_URL).origin],
    user: { modelName: 'authUser' },
    session: { modelName: 'authSession' },
    account: { modelName: 'authAccount' },
    verification: { modelName: 'authVerification' },
    emailAndPassword: {
      enabled: true,
      disableSignUp: false,
      autoSignIn: false,
    },
    logger: { disabled: true },
  });

  const credentials = await promptForCredentials();
  const result = await provisionFirstAdmin(
    { ...credentials, confirmed: true },
    {
      database: prisma,
      acquireLock: acquireProvisioningLock,
      createAuthUser: async ({ name, email, password }) => {
        const response = await auth.api.signUpEmail({
          body: { name, email, password },
        });
        return { id: response.user.id };
      },
    },
  );

  stdout.write(
    `First administrator created. Business user ID: ${result.userId}\n`,
  );
}

export async function main(
  args: string[] = process.argv.slice(2),
): Promise<void> {
  try {
    if (args.length !== 1 || args[0] !== '--confirm-first-admin') {
      throw new FirstAdminProvisioningError('CONFIRMATION_REQUIRED');
    }
    await run();
  } catch (error) {
    stdout.write(`${getFailureMessage(error)}\n`);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}
