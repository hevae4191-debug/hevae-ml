import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  getSession,
  findActorLink,
  findAuthUser,
  findUser,
  findExistingLink,
  createLink,
  createAuditEvent,
  transaction,
} = vi.hoisted(() => ({
  getSession: vi.fn(),
  findActorLink: vi.fn(),
  findAuthUser: vi.fn(),
  findUser: vi.fn(),
  findExistingLink: vi.fn(),
  createLink: vi.fn(),
  createAuditEvent: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({
  headers: vi.fn(async () => new Headers()),
}));
vi.mock('../../src/server/auth', () => ({
  auth: { api: { getSession } },
}));
vi.mock('../../src/server/dal/prisma', () => ({
  prisma: { $transaction: transaction },
}));

import { linkAuthIdentityToUser } from '../../src/server/services/link-auth-identity';

const actorAuthUserId = 'auth-actor';
const actorUserId = 'domain-actor';
const targetAuthUserId = 'auth-target';
const targetUserId = 'domain-target';
const input = { targetAuthUserId, targetUserId };

function setAuthorizedActor({
  active = true,
  role = 'admin',
  disabledAt = null,
}: { active?: boolean; role?: string; disabledAt?: Date | null } = {}) {
  getSession.mockResolvedValue({ user: { id: actorAuthUserId } });
  findActorLink.mockResolvedValue({
    domainUser: {
      id: actorUserId,
      disabledAt,
      staffProfile: { active, role },
    },
  });
}

function setExistingTargets({
  disabledAt = null,
}: { disabledAt?: Date | null } = {}) {
  findAuthUser.mockResolvedValue({ id: targetAuthUserId });
  findUser.mockResolvedValue({ id: targetUserId, disabledAt });
  findExistingLink.mockResolvedValue(null);
}

beforeEach(() => {
  vi.clearAllMocks();
  getSession.mockResolvedValue({ user: { id: actorAuthUserId } });
  findActorLink.mockResolvedValue({
    domainUser: {
      id: actorUserId,
      disabledAt: null,
      staffProfile: { active: true, role: 'admin' },
    },
  });
  findAuthUser.mockResolvedValue({ id: targetAuthUserId });
  findUser.mockResolvedValue({ id: targetUserId, disabledAt: null });
  findExistingLink.mockResolvedValue(null);
  createLink.mockResolvedValue({
    id: 'new-link',
    authUserId: targetAuthUserId,
    userId: targetUserId,
  });
  createAuditEvent.mockResolvedValue({});

  transaction.mockImplementation(
    async (callback: (tx: object) => Promise<unknown>) =>
      callback({
        authIdentityLink: {
          findUnique: findActorLink,
          findFirst: findExistingLink,
          create: createLink,
        },
        authUser: { findUnique: findAuthUser },
        user: { findUnique: findUser },
        auditEvent: { create: createAuditEvent },
      }),
  );
});

describe('linkAuthIdentityToUser', () => {
  it.each([null, { user: {} }])(
    'rejects an absent or invalid session',
    async (session) => {
      getSession.mockResolvedValue(session);

      await expect(linkAuthIdentityToUser(input)).rejects.toMatchObject({
        code: 'UNAUTHENTICATED',
      });
      expect(transaction).not.toHaveBeenCalled();
    },
  );

  it('uses the session identity, not a caller-supplied actor ID', async () => {
    setAuthorizedActor();
    setExistingTargets();

    await linkAuthIdentityToUser({
      ...input,
      actorId: 'forged-actor',
    } as typeof input & { actorId: string });

    expect(findActorLink).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { authUserId: actorAuthUserId },
      }),
    );
    expect(createAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ actorId: actorUserId }),
      }),
    );
  });

  it('rejects an actor without a business identity link', async () => {
    findActorLink.mockResolvedValue(null);

    await expect(linkAuthIdentityToUser(input)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    expect(findAuthUser).not.toHaveBeenCalled();
  });

  it('rejects an actor without a StaffProfile', async () => {
    findActorLink.mockResolvedValue({ domainUser: { id: actorUserId } });

    await expect(linkAuthIdentityToUser(input)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it('rejects an inactive admin StaffProfile', async () => {
    setAuthorizedActor({ active: false });

    await expect(linkAuthIdentityToUser(input)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it('rejects an active StaffProfile with a non-admin role', async () => {
    setAuthorizedActor({ role: 'advisor' });

    await expect(linkAuthIdentityToUser(input)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it('rejects a disabled actor even with an active admin StaffProfile', async () => {
    setAuthorizedActor({ disabledAt: new Date() });

    await expect(linkAuthIdentityToUser(input)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    expect(findAuthUser).not.toHaveBeenCalled();
  });

  it('rejects an unknown Better Auth target user', async () => {
    findAuthUser.mockResolvedValue(null);

    await expect(linkAuthIdentityToUser(input)).rejects.toMatchObject({
      code: 'TARGET_NOT_FOUND',
    });
    expect(createLink).not.toHaveBeenCalled();
  });

  it('rejects an unknown business target user', async () => {
    findUser.mockResolvedValue(null);

    await expect(linkAuthIdentityToUser(input)).rejects.toMatchObject({
      code: 'TARGET_NOT_FOUND',
    });
    expect(createLink).not.toHaveBeenCalled();
  });

  it('rejects a disabled business target', async () => {
    setExistingTargets({ disabledAt: new Date() });

    await expect(linkAuthIdentityToUser(input)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    expect(createLink).not.toHaveBeenCalled();
    expect(createAuditEvent).not.toHaveBeenCalled();
  });

  it('rejects a target AuthUser that is already linked', async () => {
    findExistingLink.mockResolvedValue({ id: 'existing' });

    await expect(linkAuthIdentityToUser(input)).rejects.toMatchObject({
      code: 'ALREADY_LINKED',
    });
    expect(createLink).not.toHaveBeenCalled();
  });

  it('rejects a target User that is already linked', async () => {
    findExistingLink.mockResolvedValue({ id: 'existing' });

    await expect(linkAuthIdentityToUser(input)).rejects.toMatchObject({
      code: 'ALREADY_LINKED',
    });
    expect(findExistingLink).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [{ authUserId: targetAuthUserId }, { userId: targetUserId }],
        },
      }),
    );
  });

  it.each([
    ['same@example.invalid', 'same@example.invalid'],
    ['auth@example.invalid', 'business@example.invalid'],
  ])(
    'uses explicit target IDs regardless of target e-mails (%s, %s)',
    async (authEmail, businessEmail) => {
      setExistingTargets();
      findAuthUser.mockResolvedValue({
        id: targetAuthUserId,
        email: authEmail,
      });
      findUser.mockResolvedValue({
        id: targetUserId,
        disabledAt: null,
        studentProfile: { email: businessEmail },
      });

      await linkAuthIdentityToUser(input);

      expect(findAuthUser).toHaveBeenCalledWith({
        where: { id: targetAuthUserId },
        select: { id: true },
      });
      expect(findUser).toHaveBeenCalledWith({
        where: { id: targetUserId },
        select: { id: true, disabledAt: true },
      });
      expect(findAuthUser).not.toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ email: expect.anything() }),
        }),
      );
      expect(findUser).not.toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ email: expect.anything() }),
        }),
      );
    },
  );

  it('creates the explicit link and audit event in one transaction', async () => {
    setAuthorizedActor();
    setExistingTargets();

    await expect(linkAuthIdentityToUser(input)).resolves.toMatchObject({
      authUserId: targetAuthUserId,
      userId: targetUserId,
    });

    expect(transaction).toHaveBeenCalledOnce();
    expect(createLink).toHaveBeenCalledWith({
      data: { authUserId: targetAuthUserId, userId: targetUserId },
    });
    expect(createAuditEvent).toHaveBeenCalledWith({
      data: {
        userId: targetUserId,
        actorId: actorUserId,
        actorType: 'user',
        entityType: 'auth_identity_link',
        entityId: 'new-link',
        action: 'auth_identity.linked',
        metadata: { targetAuthUserId, targetUserId },
      },
    });
    expect(createAuditEvent.mock.calls[0][0].data.metadata).toEqual({
      targetAuthUserId,
      targetUserId,
    });
  });

  it('maps a unique constraint race to a controlled conflict', async () => {
    createLink.mockRejectedValue({ code: 'P2002' });

    await expect(linkAuthIdentityToUser(input)).rejects.toMatchObject({
      code: 'LINK_CONFLICT',
    });
    expect(createAuditEvent).not.toHaveBeenCalled();
  });

  it('propagates audit failure so the transaction cannot report success', async () => {
    const auditFailure = new Error('audit write failed');
    createAuditEvent.mockRejectedValue(auditFailure);

    await expect(linkAuthIdentityToUser(input)).rejects.toBe(auditFailure);
    expect(createLink).toHaveBeenCalledOnce();
    expect(createAuditEvent).toHaveBeenCalledOnce();
  });
});
