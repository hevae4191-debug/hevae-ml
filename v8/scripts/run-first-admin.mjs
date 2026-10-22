import { existsSync } from 'node:fs';
import { stderr } from 'node:process';
import process from 'node:process';
import { URL, fileURLToPath } from 'node:url';
import { registerHooks } from 'node:module';
import { loadEnvConfig } from '@next/env';

if (process.argv.length !== 3 || process.argv[2] !== '--confirm-first-admin') {
  stderr.write(
    'Pass --confirm-first-admin to confirm this one-time operation.',
  );
  process.exitCode = 1;
} else {
  try {
    loadEnvConfig(process.cwd());
    registerHooks({
      resolve(specifier, context, nextResolve) {
        if (
          specifier.startsWith('.') &&
          context.parentURL?.startsWith('file:') &&
          !specifier.endsWith('.ts')
        ) {
          const typescriptUrl = new URL(`${specifier}.ts`, context.parentURL);
          if (existsSync(fileURLToPath(typescriptUrl))) {
            return nextResolve(`${specifier}.ts`, context);
          }
        }
        return nextResolve(specifier, context);
      },
    });
    const cli = await import('../src/server/scripts/first-admin-cli.ts');
    await cli.main(['--confirm-first-admin']);
  } catch {
    stderr.write(
      'Could not start the provisioning CLI. No error details or credentials were printed.',
    );
    process.exitCode = 1;
  }
}
