import { describe, expect, it } from 'vitest';
import { serverEnvSchema } from '../../src/server/config/env-schema';

describe('serverEnvSchema', () => {
  it('accepts a MySQL URL and a supported runtime environment', () => {
    const result = serverEnvSchema.safeParse({
      NODE_ENV: 'test',
      DATABASE_URL: 'mysql://unit-test:unit-test@127.0.0.1:3307/unit_test',
    });

    expect(result.success).toBe(true);
  });

  it('defaults NODE_ENV when it is absent', () => {
    const result = serverEnvSchema.safeParse({
      DATABASE_URL: 'mysql://unit-test:unit-test@127.0.0.1:3307/unit_test',
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.NODE_ENV).toBe('development');
    }
  });

  it('rejects a missing database URL', () => {
    expect(serverEnvSchema.safeParse({ NODE_ENV: 'test' }).success).toBe(false);
  });

  it('rejects a non-MySQL URL', () => {
    const result = serverEnvSchema.safeParse({
      NODE_ENV: 'test',
      DATABASE_URL: 'https://example.invalid',
    });

    expect(result.success).toBe(false);
  });
});
