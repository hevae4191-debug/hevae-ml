import 'server-only';

import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaClient } from './generated/client';
import { serverEnv } from '../config/env';
import { parseMariaDbPoolConfig } from './database-url';

const globalForPrisma = globalThis as typeof globalThis & {
  hevaePrisma?: PrismaClient;
};

function createPrismaClient(): PrismaClient {
  const adapter = new PrismaMariaDb(
    parseMariaDbPoolConfig(serverEnv.DATABASE_URL),
  );
  return new PrismaClient({ adapter });
}

export const prisma = globalForPrisma.hevaePrisma ?? createPrismaClient();

if (serverEnv.NODE_ENV !== 'production') {
  globalForPrisma.hevaePrisma = prisma;
}
