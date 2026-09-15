import { Prisma } from '@prisma/client';
import { newMembershipQrToken } from './qr';

export const BOOK_BONUS_CODE = 'BOOK_BONUS_2Y';
export const BOOK_BONUS_MONTHS = 24;

export async function grantBookBonusMembership(tx: Prisma.TransactionClient, userId: string) {
  const now = new Date();
  const active = await tx.membership.findFirst({
    where: { userId, status: 'ACTIVE', expiresAt: { gt: now } },
    orderBy: { expiresAt: 'desc' },
  });

  if (active) {
    const expiresAt = new Date(active.expiresAt);
    expiresAt.setMonth(expiresAt.getMonth() + BOOK_BONUS_MONTHS);
    return tx.membership.update({
      where: { id: active.id },
      data: {
        expiresAt,
        ...(active.qrToken ? {} : { qrToken: newMembershipQrToken() }),
      },
    });
  }

  let plan = await tx.membershipPlan.findUnique({ where: { code: BOOK_BONUS_CODE } });
  if (!plan) {
    plan = await tx.membershipPlan.create({
      data: {
        name: 'Book Bonus 2 Year',
        code: BOOK_BONUS_CODE,
        priceCents: 0,
        durationMonths: BOOK_BONUS_MONTHS,
        isActive: false,
      },
    });
  }

  const startedAt = now;
  const expiresAt = new Date(startedAt);
  expiresAt.setMonth(expiresAt.getMonth() + plan.durationMonths);

  return tx.membership.create({
    data: {
      userId,
      planId: plan.id,
      startedAt,
      expiresAt,
      status: 'ACTIVE',
      qrToken: newMembershipQrToken(),
    },
  });
}

export async function grantBookOrderBonus(
  tx: Prisma.TransactionClient,
  order: { id: string; userId: string; membershipGrantedAt: Date | null },
) {
  if (order.membershipGrantedAt) return order;
  await grantBookBonusMembership(tx, order.userId);
  return tx.bookOrder.update({
    where: { id: order.id },
    data: { membershipGrantedAt: new Date() },
  });
}
