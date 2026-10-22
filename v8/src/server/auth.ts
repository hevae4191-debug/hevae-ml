import 'server-only';

import { prismaAdapter } from '@better-auth/prisma-adapter';
import { betterAuth } from 'better-auth';
import { authEnvSchema } from './config/auth-env-schema';
import { prisma } from './dal/prisma';

const parsedAuthEnv = authEnvSchema.safeParse(process.env);

if (!parsedAuthEnv.success) {
  throw new Error(
    'Invalid Better Auth configuration. Set BETTER_AUTH_SECRET (at least 32 characters) and a valid BETTER_AUTH_URL.',
  );
}

const authEnv = parsedAuthEnv.data;

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: 'mysql' }),
  secret: authEnv.BETTER_AUTH_SECRET,
  baseURL: authEnv.BETTER_AUTH_URL,
  trustedOrigins: [new URL(authEnv.BETTER_AUTH_URL).origin],
  user: { modelName: 'authUser' },
  session: { modelName: 'authSession' },
  account: { modelName: 'authAccount' },
  verification: { modelName: 'authVerification' },
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
  },
});
