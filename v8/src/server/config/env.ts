import 'server-only';

import { serverEnvSchema } from './env-schema';

const parsedServerEnv = serverEnvSchema.safeParse(process.env);

if (!parsedServerEnv.success) {
  throw new Error(
    'Invalid server environment configuration. Check required variables without sharing their values.',
  );
}

export const serverEnv = parsedServerEnv.data;
