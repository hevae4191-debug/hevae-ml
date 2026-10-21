import { loadEnvConfig } from '@next/env';
import { defineConfig, env } from 'prisma/config';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = dirname(fileURLToPath(import.meta.url));
loadEnvConfig(projectRoot);

export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: {
    url: env('DATABASE_URL'),
  },
});
