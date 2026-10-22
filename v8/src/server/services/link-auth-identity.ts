import 'server-only';

import { headers } from 'next/headers';
import { auth } from '../auth';
import { prisma } from '../dal/prisma';

type LinkAuthIdentityInput = {
  targetAuthUserId: string;
  targetUserId: string;
};

type LinkAuthIdentityErrorCode =
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'TARGET_NOT_FOUND'
  | 'ALREADY_LINKED'
  | 'LINK_CONFLICT';

export class LinkAuthIdentityError extends Error {
  constructor(public readonly code: LinkAuthIdentityErrorCode) {
    super(code);
    this.name = 'LinkAuthIdentityError';
  }
}

function isPrismaErrorCode(error: unknown, code: string): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === code
  );
}

export async function linkAuthIdentityToUser({
  targetAuthUserId,
  targetUserId,
}: LinkAuthIdentityInput) {
  const requestHeaders = await headers();
  const session = await auth.api.getSession({ headers: requestHeaders });
  const actorAuthUserId = session?.user?.id;

  if (!actorAuthUserId) {
    throw new LinkAuthIdentityError('UNAUTHENTICATED');
  }

  return prisma.$transaction(async (transaction) => {
    const actorLink = await transaction.authIdentityLink.findUnique({
      where: { authUserId: actorAuthUserId },
      include: { domainUser: { include: { staffProfile: true } } },
    });
    const actorUser = actorLink?.domainUser;
    const staffProfile = actorUser?.staffProfile;

    if (
      !actorLink ||
      !actorUser ||
      actorUser.disabledAt !== null ||
      !staffProfile
    ) {
      throw new LinkAuthIdentityError('FORBIDDEN');
    }
    if (!staffProfile.active || staffProfile.role !== 'admin') {
      throw new LinkAuthIdentityError('FORBIDDEN');
    }

    const [targetAuthUser, targetUser] = await Promise.all([
      transaction.authUser.findUnique({
        where: { id: targetAuthUserId },
        select: { id: true },
      }),
      transaction.user.findUnique({
        where: { id: targetUserId },
        select: { id: true, disabledAt: true },
      }),
    ]);

    if (!targetAuthUser || !targetUser) {
      throw new LinkAuthIdentityError('TARGET_NOT_FOUND');
    }
    if (targetUser.disabledAt !== null) {
      throw new LinkAuthIdentityError('FORBIDDEN');
    }

    const existingLink = await transaction.authIdentityLink.findFirst({
      where: {
        OR: [{ authUserId: targetAuthUserId }, { userId: targetUserId }],
      },
      select: { id: true },
    });
    if (existingLink) {
      throw new LinkAuthIdentityError('ALREADY_LINKED');
    }

    let link: Awaited<ReturnType<typeof transaction.authIdentityLink.create>>;
    try {
      link = await transaction.authIdentityLink.create({
        data: {
          authUserId: targetAuthUserId,
          userId: targetUserId,
        },
      });
    } catch (error) {
      if (isPrismaErrorCode(error, 'P2002')) {
        throw new LinkAuthIdentityError('LINK_CONFLICT');
      }
      throw error;
    }

    await transaction.auditEvent.create({
      data: {
        userId: targetUserId,
        actorId: actorUser.id,
        actorType: 'user',
        entityType: 'auth_identity_link',
        entityId: link.id,
        action: 'auth_identity.linked',
        metadata: {
          targetAuthUserId,
          targetUserId,
        },
      },
    });

    return link;
  });
}
