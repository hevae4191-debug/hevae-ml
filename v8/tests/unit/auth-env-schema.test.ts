import { describe, expect, it } from 'vitest';
import { authEnvSchema } from '../../src/server/config/auth-env-schema';

describe('authEnvSchema', () => {
  it('accepts a sufficiently long secret and an HTTP(S) base URL', () => {
    expect(
      authEnvSchema.safeParse({
        BETTER_AUTH_SECRET: 'test-only-secret-that-is-at-least-32-characters',
        BETTER_AUTH_URL: 'http://localhost:3000',
      }).success,
    ).toBe(true);
  });

  it('requires both authentication settings', () => {
    expect(authEnvSchema.safeParse({}).success).toBe(false);
  });

  it('rejects secrets shorter than 32 characters', () => {
    expect(
      authEnvSchema.safeParse({
        BETTER_AUTH_SECRET: 'too-short',
        BETTER_AUTH_URL: 'https://auth.example.invalid',
      }).success,
    ).toBe(false);
  });

  it.each([
    'not-a-url',
    'ftp://auth.example.invalid',
    'https://user@auth.example.invalid',
    'https://user:password@auth.example.invalid',
    'https://auth.example.invalid?redirect=elsewhere',
    'https://auth.example.invalid#fragment',
  ])('rejects an invalid base URL: %s', (url) => {
    expect(
      authEnvSchema.safeParse({
        BETTER_AUTH_SECRET: 'test-only-secret-that-is-at-least-32-characters',
        BETTER_AUTH_URL: url,
      }).success,
    ).toBe(false);
  });
});
