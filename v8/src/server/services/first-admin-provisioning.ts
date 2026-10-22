import 'server-only';

export type FirstAdminProvisioningErrorCode =
  | 'CONFIRMATION_REQUIRED'
  | 'INVALID_INPUT'
  | 'LOCK_UNAVAILABLE'
  | 'LOCK_RELEASE_FAILED'
  | 'ADMIN_ALREADY_EXISTS'
  | 'AUTH_EMAIL_ALREADY_EXISTS'
  | 'AUTH_CREATION_FAILED'
  | 'BUSINESS_PROVISIONING_FAILED';

export class FirstAdminProvisioningError extends Error {
  constructor(public readonly code: FirstAdminProvisioningErrorCode) {
    super(code);
    this.name = 'FirstAdminProvisioningError';
  }
}

export type FirstAdminBusinessTransaction = {
  staffProfile: {
    count(args: { where: { role: 'admin' } }): Promise<number>;
    create(args: {
      data: {
        userId: string;
        role: 'admin';
        active: true;
        displayName: string;
      };
    }): Promise<unknown>;
  };
  user: {
    create(args: { data: Record<string, never> }): Promise<{ id: string }>;
  };
  authIdentityLink: {
    create(args: {
      data: { authUserId: string; userId: string };
    }): Promise<{ id: string }>;
  };
  auditEvent: {
    create(args: {
      data: {
        userId: string;
        actorId: null;
        actorType: 'system';
        entityType: 'auth_identity_link';
        entityId: string;
        action: 'auth.first_admin.provisioned';
        metadata: { authUserId: string; userId: string };
      };
    }): Promise<unknown>;
  };
};

export type FirstAdminProvisioningDatabase = {
  staffProfile: {
    count(args: { where: { role: 'admin' } }): Promise<number>;
  };
  authUser: {
    findUnique(args: {
      where: { email: string };
      select: { id: true };
    }): Promise<{ id: string } | null>;
  };
  $transaction<T>(
    callback: (transaction: FirstAdminBusinessTransaction) => Promise<T>,
  ): Promise<T>;
};

type FirstAdminProvisioningInput = {
  confirmed: boolean;
  name: string;
  email: string;
  password: string;
};

export type FirstAdminProvisioningDependencies = {
  database: FirstAdminProvisioningDatabase;
  acquireLock(): Promise<() => Promise<void>>;
  createAuthUser(input: {
    name: string;
    email: string;
    password: string;
  }): Promise<{ id: string }>;
};

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 'P2002'
  );
}

export async function provisionFirstAdmin(
  input: FirstAdminProvisioningInput,
  dependencies: FirstAdminProvisioningDependencies,
): Promise<{ authUserId: string; userId: string }> {
  if (!input.confirmed) {
    throw new FirstAdminProvisioningError('CONFIRMATION_REQUIRED');
  }

  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  if (
    !name ||
    !email ||
    input.password.length < 8 ||
    input.password.length > 128
  ) {
    throw new FirstAdminProvisioningError('INVALID_INPUT');
  }

  let releaseLock: (() => Promise<void>) | undefined;
  try {
    releaseLock = await dependencies.acquireLock();
  } catch {
    throw new FirstAdminProvisioningError('LOCK_UNAVAILABLE');
  }

  try {
    const adminCount = await dependencies.database.staffProfile.count({
      where: { role: 'admin' },
    });
    if (adminCount > 0) {
      throw new FirstAdminProvisioningError('ADMIN_ALREADY_EXISTS');
    }

    const existingAuthUser = await dependencies.database.authUser.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existingAuthUser) {
      throw new FirstAdminProvisioningError('AUTH_EMAIL_ALREADY_EXISTS');
    }

    let authUser: { id: string };
    try {
      authUser = await dependencies.createAuthUser({
        name,
        email,
        password: input.password,
      });
    } catch {
      throw new FirstAdminProvisioningError('AUTH_CREATION_FAILED');
    }

    try {
      const businessUser = await dependencies.database.$transaction(
        async (transaction) => {
          const concurrentAdminCount = await transaction.staffProfile.count({
            where: { role: 'admin' },
          });
          if (concurrentAdminCount > 0) {
            throw new FirstAdminProvisioningError('ADMIN_ALREADY_EXISTS');
          }

          const user = await transaction.user.create({ data: {} });
          await transaction.staffProfile.create({
            data: {
              userId: user.id,
              role: 'admin',
              active: true,
              displayName: name,
            },
          });
          const link = await transaction.authIdentityLink.create({
            data: { authUserId: authUser.id, userId: user.id },
          });
          await transaction.auditEvent.create({
            data: {
              userId: user.id,
              actorId: null,
              actorType: 'system',
              entityType: 'auth_identity_link',
              entityId: link.id,
              action: 'auth.first_admin.provisioned',
              metadata: { authUserId: authUser.id, userId: user.id },
            },
          });

          return user;
        },
      );

      return { authUserId: authUser.id, userId: businessUser.id };
    } catch (error) {
      if (error instanceof FirstAdminProvisioningError) {
        throw error;
      }
      if (isUniqueConstraintError(error)) {
        throw new FirstAdminProvisioningError('BUSINESS_PROVISIONING_FAILED');
      }
      throw new FirstAdminProvisioningError('BUSINESS_PROVISIONING_FAILED');
    }
  } finally {
    await releaseLock();
  }
}
