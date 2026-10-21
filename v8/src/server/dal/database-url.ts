import type { PoolConfig } from 'mariadb';

const supportedOptions = new Set([
  'connection_limit',
  'connect_timeout',
  'pool_timeout',
  'socket_timeout',
  'charset',
  'timezone',
]);

const defaultPort = 3306;
const maxPort = 65535;
// Initial defensive limit; reassess after measuring load and database capacity.
const maxConnectionLimit = 100;
const maxTimerMilliseconds = 2_147_483_647;
const maxTimeoutSeconds = Math.floor(maxTimerMilliseconds / 1000);

function parsePositiveInteger(name: string, value: string): number {
  if (!/^\d+$/.test(value)) {
    throw new Error(
      `DATABASE_URL option "${name}" must be a positive integer.`,
    );
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new Error(
      `DATABASE_URL option "${name}" must be a positive integer.`,
    );
  }
  return parsed;
}

function parseTimeoutMilliseconds(name: string, value: string): number {
  const seconds = parsePositiveInteger(name, value);
  const milliseconds = seconds * 1000;
  if (
    !Number.isFinite(milliseconds) ||
    !Number.isSafeInteger(milliseconds) ||
    seconds > maxTimeoutSeconds ||
    milliseconds > maxTimerMilliseconds
  ) {
    throw new Error(
      `DATABASE_URL option "${name}" exceeds the supported timeout limit.`,
    );
  }
  return milliseconds;
}

function decodeUrlPart(value: string, name: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    throw new Error(`DATABASE_URL contains invalid encoding in ${name}.`);
  }
}

export function parseMariaDbPoolConfig(databaseUrl: string): PoolConfig {
  let url: URL;
  try {
    url = new URL(databaseUrl);
  } catch {
    throw new Error('DATABASE_URL must be a valid MySQL connection URL.');
  }

  if (
    url.protocol !== 'mysql:' ||
    !url.hostname ||
    !url.username ||
    !url.pathname ||
    url.pathname === '/' ||
    url.hash
  ) {
    throw new Error(
      'DATABASE_URL must include a MySQL host, user, and database name.',
    );
  }

  for (const key of url.searchParams.keys()) {
    if (!supportedOptions.has(key)) {
      throw new Error(
        `DATABASE_URL option "${key}" is not supported by the MariaDB adapter.`,
      );
    }
    if (url.searchParams.getAll(key).length !== 1) {
      throw new Error(`DATABASE_URL option "${key}" must appear only once.`);
    }
  }

  const database = decodeUrlPart(url.pathname.slice(1), 'the database name');
  if (!database || database.includes('/')) {
    throw new Error('DATABASE_URL must include a database name.');
  }

  const port = url.port ? Number(url.port) : defaultPort;
  if (!Number.isInteger(port) || port < 1 || port > maxPort) {
    throw new Error('DATABASE_URL port must be an integer from 1 to 65535.');
  }

  const poolConfig: PoolConfig = {
    host: url.hostname.replace(/^\[|\]$/g, ''),
    port,
    user: decodeUrlPart(url.username, 'the username'),
    password: decodeUrlPart(url.password, 'the password'),
    database,
  };

  const connectionLimit = url.searchParams.get('connection_limit');
  if (connectionLimit !== null) {
    const parsedConnectionLimit = parsePositiveInteger(
      'connection_limit',
      connectionLimit,
    );
    if (parsedConnectionLimit > maxConnectionLimit) {
      throw new Error(
        `DATABASE_URL option "connection_limit" must not exceed ${maxConnectionLimit}.`,
      );
    }
    poolConfig.connectionLimit = parsedConnectionLimit;
  }

  const connectTimeout = url.searchParams.get('connect_timeout');
  if (connectTimeout !== null) {
    poolConfig.connectTimeout = parseTimeoutMilliseconds(
      'connect_timeout',
      connectTimeout,
    );
  }

  const poolTimeout = url.searchParams.get('pool_timeout');
  if (poolTimeout !== null) {
    poolConfig.acquireTimeout = parseTimeoutMilliseconds(
      'pool_timeout',
      poolTimeout,
    );
  }

  const socketTimeout = url.searchParams.get('socket_timeout');
  if (socketTimeout !== null) {
    poolConfig.socketTimeout = parseTimeoutMilliseconds(
      'socket_timeout',
      socketTimeout,
    );
  }

  const charset = url.searchParams.get('charset');
  if (charset !== null) {
    poolConfig.charset = charset;
  }

  const timezone = url.searchParams.get('timezone');
  if (timezone !== null) {
    poolConfig.timezone = timezone;
  }

  return poolConfig;
}
