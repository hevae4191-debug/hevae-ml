import { readFile } from 'node:fs/promises';
import { describe, expect, it, vi } from 'vitest';
import {
  type FirstAdminBusinessTransaction,
  type FirstAdminProvisioningDatabase,
  provisionFirstAdmin,
} from '../../src/server/services/first-admin-provisioning';

vi.mock('server-only', () => ({}));

const credentials = {
  confirmed: true,
  name: 'First Admin',
  email: 'ADMIN@example.invalid',
  password: 'a-secret-password',
};

function createFixture() {
  let adminCount = 0;
  let authIdentityExists = false;
  const transaction: FirstAdminBusinessTransaction = {
    staffProfile: {
      count: vi.fn(async () => adminCount),
      create: vi.fn(async () => {
        adminCount += 1;
      }),
    },
    user: {
      create: vi.fn(async () => ({ id: 'business-user-id' })),
    },
    authIdentityLink: {
      create: vi.fn(async () => ({ id: 'identity-link-id' })),
    },
    auditEvent: {
      create: vi.fn(async () => undefined),
    },
  };
  const database: FirstAdminProvisioningDatabase = {
    staffProfile: {
      count: vi.fn(async () => adminCount),
    },
    authUser: {
      findUnique: vi.fn(async () =>
        authIdentityExists ? { id: 'auth-user-id' } : null,
      ),
    },
    $transaction: vi.fn(async (callback) => {
      const adminCountBeforeTransaction = adminCount;
      try {
        return await callback(transaction);
      } catch (error) {
        adminCount = adminCountBeforeTransaction;
        throw error;
      }
    }),
  };
  const releaseLock = vi.fn(async () => undefined);
  const acquireLock = vi.fn(async () => releaseLock);
  const createAuthUser = vi.fn(async () => {
    authIdentityExists = true;
    return { id: 'auth-user-id' };
  });

  return {
    dependencies: { database, acquireLock, createAuthUser },
    database,
    transaction,
    releaseLock,
    createAuthUser,
  };
}

describe('provisionFirstAdmin', () => {
  it('requires explicit confirmation before acquiring the lock', async () => {
    const fixture = createFixture();

    await expect(
      provisionFirstAdmin(
        { ...credentials, confirmed: false },
        fixture.dependencies,
      ),
    ).rejects.toMatchObject({ code: 'CONFIRMATION_REQUIRED' });
    expect(fixture.dependencies.acquireLock).not.toHaveBeenCalled();
  });

  it('refuses any existing admin profile, regardless of active or user state', async () => {
    const fixture = createFixture();
    vi.mocked(fixture.database.staffProfile.count).mockResolvedValue(1);

    await expect(
      provisionFirstAdmin(credentials, fixture.dependencies),
    ).rejects.toMatchObject({ code: 'ADMIN_ALREADY_EXISTS' });
    expect(fixture.database.staffProfile.count).toHaveBeenCalledWith({
      where: { role: 'admin' },
    });
    expect(fixture.createAuthUser).not.toHaveBeenCalled();
  });

  it('refuses an email already used by Better Auth', async () => {
    const fixture = createFixture();
    vi.mocked(fixture.database.authUser.findUnique).mockResolvedValue({
      id: 'existing-auth-user',
    });

    await expect(
      provisionFirstAdmin(credentials, fixture.dependencies),
    ).rejects.toMatchObject({ code: 'AUTH_EMAIL_ALREADY_EXISTS' });
    expect(fixture.database.authUser.findUnique).toHaveBeenCalledWith({
      where: { email: 'admin@example.invalid' },
      select: { id: true },
    });
    expect(fixture.createAuthUser).not.toHaveBeenCalled();
  });

  it('does not create business privileges when Better Auth creation fails', async () => {
    const fixture = createFixture();
    vi.mocked(fixture.createAuthUser).mockRejectedValue(
      new Error(credentials.password),
    );

    await expect(
      provisionFirstAdmin(credentials, fixture.dependencies),
    ).rejects.toMatchObject({
      code: 'AUTH_CREATION_FAILED',
      message: 'AUTH_CREATION_FAILED',
    });
    expect(fixture.database.$transaction).not.toHaveBeenCalled();
  });

  it('reports a recoverable partial state if business writes fail', async () => {
    const fixture = createFixture();
    vi.mocked(fixture.transaction.staffProfile.create).mockRejectedValue(
      new Error('database failure'),
    );

    await expect(
      provisionFirstAdmin(credentials, fixture.dependencies),
    ).rejects.toMatchObject({ code: 'BUSINESS_PROVISIONING_FAILED' });
    expect(fixture.releaseLock).toHaveBeenCalledOnce();
  });

  it('writes the audit event with the system actor and both explicit identity IDs', async () => {
    const fixture = createFixture();

    await expect(
      provisionFirstAdmin(credentials, fixture.dependencies),
    ).resolves.toEqual({
      authUserId: 'auth-user-id',
      userId: 'business-user-id',
    });

    expect(fixture.transaction.user.create).toHaveBeenCalledWith({ data: {} });
    expect(fixture.transaction.authIdentityLink.create).toHaveBeenCalledWith({
      data: {
        authUserId: 'auth-user-id',
        userId: 'business-user-id',
      },
    });
    expect(fixture.transaction.auditEvent.create).toHaveBeenCalledWith({
      data: {
        userId: 'business-user-id',
        actorId: null,
        actorType: 'system',
        entityType: 'auth_identity_link',
        entityId: 'identity-link-id',
        action: 'auth.first_admin.provisioned',
        metadata: {
          authUserId: 'auth-user-id',
          userId: 'business-user-id',
        },
      },
    });
  });

  it('does not select a business user by email or merge an existing identity', async () => {
    const fixture = createFixture();

    await provisionFirstAdmin(credentials, fixture.dependencies);

    expect(fixture.transaction.user.create).toHaveBeenCalledWith({ data: {} });
    expect(fixture.transaction.authIdentityLink.create).toHaveBeenCalledWith({
      data: {
        authUserId: 'auth-user-id',
        userId: 'business-user-id',
      },
    });
  });

  it('fails closed on a concurrent unique constraint conflict', async () => {
    const fixture = createFixture();
    vi.mocked(fixture.transaction.authIdentityLink.create).mockRejectedValue({
      code: 'P2002',
    });

    await expect(
      provisionFirstAdmin(credentials, fixture.dependencies),
    ).rejects.toMatchObject({ code: 'BUSINESS_PROVISIONING_FAILED' });
  });

  it('fails if the audit write fails in the business transaction', async () => {
    const fixture = createFixture();
    vi.mocked(fixture.transaction.auditEvent.create).mockRejectedValue(
      new Error('audit failure'),
    );

    await expect(
      provisionFirstAdmin(credentials, fixture.dependencies),
    ).rejects.toMatchObject({ code: 'BUSINESS_PROVISIONING_FAILED' });
  });

  it('refuses a second run after successful initialization', async () => {
    const fixture = createFixture();

    await provisionFirstAdmin(credentials, fixture.dependencies);
    await expect(
      provisionFirstAdmin(credentials, fixture.dependencies),
    ).rejects.toMatchObject({ code: 'ADMIN_ALREADY_EXISTS' });

    expect(fixture.createAuthUser).toHaveBeenCalledOnce();
  });

  it('detects a leftover authentication identity after a failed business transaction', async () => {
    const fixture = createFixture();
    vi.mocked(fixture.transaction.auditEvent.create).mockRejectedValue(
      new Error('audit failure'),
    );

    await expect(
      provisionFirstAdmin(credentials, fixture.dependencies),
    ).rejects.toMatchObject({ code: 'BUSINESS_PROVISIONING_FAILED' });
    await expect(
      provisionFirstAdmin(credentials, fixture.dependencies),
    ).rejects.toMatchObject({ code: 'AUTH_EMAIL_ALREADY_EXISTS' });

    expect(fixture.createAuthUser).toHaveBeenCalledOnce();
  });

  it('does not log a password or expose it in sanitized failures', async () => {
    const fixture = createFixture();
    const log = vi.spyOn(console, 'log');
    const errorLog = vi.spyOn(console, 'error');
    vi.mocked(fixture.createAuthUser).mockRejectedValue(
      new Error(credentials.password),
    );

    let failure: unknown;
    try {
      await provisionFirstAdmin(credentials, fixture.dependencies);
    } catch (error) {
      failure = error;
    }

    expect(log).not.toHaveBeenCalled();
    expect(errorLog).not.toHaveBeenCalled();
    expect(String(failure)).not.toContain(credentials.password);
    vi.restoreAllMocks();
  });

  it('keeps public sign-up disabled in the normal Better Auth instance', async () => {
    const authConfig = await readFile(
      new URL('../../src/server/auth.ts', import.meta.url),
      'utf8',
    );

    expect(authConfig).toMatch(/disableSignUp:\s*true/);
  });

  it('uses a CLI-only sign-up instance without creating a session', async () => {
    const cliSource = await readFile(
      new URL('../../src/server/scripts/first-admin-cli.ts', import.meta.url),
      'utf8',
    );

    expect(cliSource).toMatch(/disableSignUp:\s*false/);
    expect(cliSource).toMatch(/autoSignIn:\s*false/);
    expect(cliSource).toMatch(/transaction:\s*true/);
    expect(cliSource).toMatch(/logger:\s*\{\s*disabled:\s*true\s*\}/);
  });
});
