import { z } from 'zod';

export const authEnvSchema = z.object({
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url().refine((value) => {
    try {
      const url = new URL(value);
      return (
        (url.protocol === 'http:' || url.protocol === 'https:') &&
        url.username === '' &&
        url.password === '' &&
        !url.search &&
        !url.hash
      );
    } catch {
      return false;
    }
  }, 'must be an HTTP(S) base URL without credentials, query, or fragment'),
});
