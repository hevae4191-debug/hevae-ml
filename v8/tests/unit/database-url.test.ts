import { describe, expect, it } from 'vitest';
import { parseMariaDbPoolConfig } from '../../src/server/dal/database-url';

describe('parseMariaDbPoolConfig', () => {
  it('maps MySQL URL credentials and supported adapter options', () => {
    const result = parseMariaDbPoolConfig(
      'mysql://user%40example:p%40ss@db.example.invalid:3307/hevae%20v8?connection_limit=8&connect_timeout=5&pool_timeout=12&socket_timeout=30&charset=utf8mb4&timezone=Z',
    );

    expect(result).toMatchObject({
      host: 'db.example.invalid',
      port: 3307,
      user: 'user@example',
      password: 'p@ss',
      database: 'hevae v8',
      connectionLimit: 8,
      connectTimeout: 5000,
      acquireTimeout: 12000,
      socketTimeout: 30000,
      charset: 'utf8mb4',
      timezone: 'Z',
    });
  });

  it('uses the MySQL default port when none is specified', () => {
    expect(
      parseMariaDbPoolConfig('mysql://user:password@db.example.invalid/hevae'),
    ).toMatchObject({ port: 3306 });
  });

  it.each([1, 100])('accepts connection_limit=%i', (connectionLimit) => {
    expect(
      parseMariaDbPoolConfig(
        `mysql://test-user:test-password@db.example.invalid/hevae?connection_limit=${connectionLimit}`,
      ).connectionLimit,
    ).toBe(connectionLimit);
  });

  it('leaves connectionLimit unset when the option is omitted', () => {
    expect(
      parseMariaDbPoolConfig(
        'mysql://test-user:test-password@db.example.invalid/hevae',
      ).connectionLimit,
    ).toBeUndefined();
  });

  it.each(['0', '-1', '101', '1.5', 'not-a-number', '9007199254740993'])(
    'rejects connection_limit=%s',
    (connectionLimit) => {
      expect(() =>
        parseMariaDbPoolConfig(
          `mysql://test-user:test-password@db.example.invalid/hevae?connection_limit=${connectionLimit}`,
        ),
      ).toThrow();
    },
  );

  it.each([1, 65535])('accepts valid port %i', (port) => {
    expect(
      parseMariaDbPoolConfig(
        `mysql://user:password@db.example.invalid:${port}/hevae`,
      ).port,
    ).toBe(port);
  });

  it.each([
    ['zero', '0'],
    ['above the maximum', '65536'],
    ['malformed', 'not-a-port'],
  ])('rejects a %s port', (_description, port) => {
    expect(() =>
      parseMariaDbPoolConfig(
        `mysql://user:password@db.example.invalid:${port}/hevae`,
      ),
    ).toThrow();
  });

  it('rejects unsupported query options instead of dropping them', () => {
    expect(() =>
      parseMariaDbPoolConfig(
        'mysql://user:password@db.example.invalid/hevae?sslaccept=strict',
      ),
    ).toThrow('is not supported by the MariaDB adapter');
  });

  it('rejects repeated options', () => {
    expect(() =>
      parseMariaDbPoolConfig(
        'mysql://user:password@db.example.invalid/hevae?connection_limit=2&connection_limit=4',
      ),
    ).toThrow('must appear only once');
  });

  it('rejects invalid timeout values', () => {
    expect(() =>
      parseMariaDbPoolConfig(
        'mysql://user:password@db.example.invalid/hevae?connect_timeout=0',
      ),
    ).toThrow('must be a positive integer');
  });

  it.each([
    ['connect_timeout', '2147483', 2_147_483_000],
    ['pool_timeout', '2147483', 2_147_483_000],
    ['socket_timeout', '2147483', 2_147_483_000],
  ])(
    'converts %s at the maximum supported seconds limit',
    (option, seconds, expected) => {
      expect(
        parseMariaDbPoolConfig(
          `mysql://user:password@db.example.invalid/hevae?${option}=${seconds}`,
        ),
      ).toMatchObject({
        [option === 'pool_timeout'
          ? 'acquireTimeout'
          : option === 'connect_timeout'
            ? 'connectTimeout'
            : 'socketTimeout']: expected,
      });
    },
  );

  it.each(['connect_timeout', 'pool_timeout', 'socket_timeout'])(
    'rejects %s above the supported timer limit',
    (option) => {
      expect(() =>
        parseMariaDbPoolConfig(
          `mysql://user:password@db.example.invalid/hevae?${option}=2147484`,
        ),
      ).toThrow();
    },
  );

  it('rejects timeout input beyond safe integer precision', () => {
    expect(() =>
      parseMariaDbPoolConfig(
        'mysql://user:password@db.example.invalid/hevae?connect_timeout=9007199254740993',
      ),
    ).toThrow();
  });

  it('rejects malformed database-name encoding', () => {
    expect(() =>
      parseMariaDbPoolConfig('mysql://user:password@db.example.invalid/hevae%'),
    ).toThrow('invalid encoding');
  });

  it('rejects non-MySQL protocols and incomplete URLs', () => {
    expect(() =>
      parseMariaDbPoolConfig(
        'postgresql://user:password@db.example.invalid/hevae',
      ),
    ).toThrow('must include a MySQL host, user, and database name');

    expect(() =>
      parseMariaDbPoolConfig('mysql://user:password@db.example.invalid'),
    ).toThrow('must include a MySQL host, user, and database name');
  });
});
