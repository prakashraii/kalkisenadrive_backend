import { Prisma } from '@prisma/client';
import { newMembershipQrToken } from './qr';

export async function activateMembership(
  tx: Prisma.TransactionClient,
  membership: { id: string; qrToken: string | null; plan: { durationMonths: number } },
) {
  const now = new Date();
  const expiresAt = new Date(now);
  expiresAt.setMonth(expiresAt.getMonth() + membership.plan.durationMonths);
  return tx.membership.update({
    where: { id: membership.id },
    data: {
      status: 'ACTIVE',
      startedAt: now,
      expiresAt,
      qrToken: membership.qrToken ?? newMembershipQrToken(),
    },
  });
}

export async function ensureMembershipQrToken(
  tx: Prisma.TransactionClient,
  membership: { id: string; qrToken: string | null },
) {
  if (membership.qrToken) return membership.qrToken;
  const qrToken = newMembershipQrToken();
  await tx.membership.update({ where: { id: membership.id }, data: { qrToken } });
  return qrToken;
}
