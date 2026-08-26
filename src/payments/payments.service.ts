import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PaymentMethod, PaymentPurpose, PaymentStatus, Prisma } from '@prisma/client';
import { paginateMeta } from '../common/dto/pagination.dto';
import { padId } from '../common/ids';
import { grantBookOrderBonus } from '../memberships/book-bonus';
import { PrismaService } from '../prisma/prisma.service';
import { PaymentQueryDto, UpsertBankAccountDto, UpsertWalletAccountDto } from './dto/payment.dto';

export type RecordPaymentInput = {
  userId: string;
  amountCents: number;
  method: PaymentMethod;
  purpose: PaymentPurpose;
  idempotencyKey?: string;
};

@Injectable()
export class PaymentsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: PaymentQueryDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 10));
    const where: Prisma.PaymentWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.purpose) where.purpose = query.purpose;
    if (query.method) where.method = query.method;
    if (query.userId) where.userId = query.userId;
    if (query.search) {
      where.OR = [
        { publicId: { contains: query.search, mode: 'insensitive' } },
        { user: { name: { contains: query.search, mode: 'insensitive' } } },
        { user: { phone: { contains: query.search } } },
        { user: { memberCode: { contains: query.search, mode: 'insensitive' } } },
      ];
    }
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.payment.count({ where }),
      this.prisma.payment.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { user: true, donation: true, membership: { include: { plan: true } }, bookOrder: true },
      }),
    ]);
    return {
      data: rows.map((p, i) => this.toRow(p, (page - 1) * limit + i + 1)),
      meta: paginateMeta(total, page, limit),
    };
  }

  async get(id: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { id },
      include: { user: true, donation: true, membership: { include: { plan: true } }, bookOrder: true },
    });
    if (!payment) throw new NotFoundException('Payment not found');
    return this.toRow(payment, 1);
  }

  async approve(id: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { id },
      include: { bookOrder: true },
    });
    if (!payment) throw new NotFoundException('Payment not found');
    if (payment.status !== 'PENDING') throw new BadRequestException('Only pending payments can be approved');
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.payment.update({
        where: { id },
        data: { status: 'APPROVED', paidAt: new Date() },
      });
      if (payment.purpose === 'BOOK_ORDER' && payment.bookOrder) {
        await tx.bookOrder.update({
          where: { id: payment.bookOrder.id },
          data: { status: 'APPROVED' },
        });
        await grantBookOrderBonus(tx, payment.bookOrder);
      }
      return updated;
    });
  }

  async reject(id: string) {
    const payment = await this.prisma.payment.findUnique({ where: { id } });
    if (!payment) throw new NotFoundException('Payment not found');
    if (payment.status !== 'PENDING') throw new BadRequestException('Only pending payments can be rejected');
    return this.prisma.payment.update({
      where: { id },
      data: { status: 'REJECTED' },
    });
  }

  async record(tx: Prisma.TransactionClient, input: RecordPaymentInput) {
    const count = await tx.payment.count();
    if (input.method === 'WALLET') {
      const wallet = await tx.wallet.findUnique({ where: { userId: input.userId } });
      if (!wallet || wallet.balanceCents < input.amountCents) {
        throw new BadRequestException('Insufficient wallet balance');
      }
      await tx.wallet.update({
        where: { id: wallet.id },
        data: { balanceCents: { decrement: input.amountCents } },
      });
      const payment = await tx.payment.create({
        data: {
          publicId: padId('TRA', 99 + count),
          userId: input.userId,
          amountCents: input.amountCents,
          method: 'WALLET',
          purpose: input.purpose,
          status: 'APPROVED',
          paidAt: new Date(),
        },
      });
      await tx.walletTransaction.create({
        data: {
          walletId: wallet.id,
          type: 'DEBIT',
          amountCents: input.amountCents,
          paymentId: payment.id,
          idempotencyKey: input.idempotencyKey ?? `pay-${payment.id}`,
          note: input.purpose,
        },
      });
      return payment;
    }
    return tx.payment.create({
      data: {
        publicId: padId('TRA', 99 + count),
        userId: input.userId,
        amountCents: input.amountCents,
        method: 'BANK',
        purpose: input.purpose,
        status: 'PENDING',
      },
    });
  }

  async summary() {
    const [approved, all, bank, wallet] = await this.prisma.$transaction([
      this.prisma.payment.aggregate({ where: { status: 'APPROVED' }, _sum: { amountCents: true } }),
      this.prisma.payment.aggregate({ _sum: { amountCents: true } }),
      this.prisma.payment.aggregate({
        where: { status: 'APPROVED', method: 'BANK' },
        _sum: { amountCents: true },
      }),
      this.prisma.payment.aggregate({
        where: { status: 'APPROVED', method: 'WALLET' },
        _sum: { amountCents: true },
      }),
    ]);
    return {
      balanceCents: approved._sum.amountCents ?? 0,
      totalTransactionCents: all._sum.amountCents ?? 0,
      bankCents: bank._sum.amountCents ?? 0,
      walletCents: wallet._sum.amountCents ?? 0,
    };
  }

  async getPaymentMethods() {
    const [banks, wallets] = await Promise.all([this.listBanks(), this.listWallets()]);
    return {
      data: [
        {
          id: 'bank',
          name: 'Bank Transfer',
          type: 'bank',
          enabled: banks.length > 0,
          accounts: banks,
        },
        {
          id: 'wallet',
          name: 'Wallet',
          type: 'wallet',
          enabled: true,
          accounts: wallets,
        },
        ...wallets.map((w) => ({
          id: w.id,
          name: w.name,
          type: 'gateway' as const,
          enabled: true,
          account: w,
        })),
      ],
    };
  }

  listBanks() {
    return this.prisma.bankAccount.findMany({ orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }] });
  }

  async getBank(id: string) {
    const bank = await this.prisma.bankAccount.findUnique({ where: { id } });
    if (!bank) throw new NotFoundException('Bank account not found');
    return bank;
  }

  async createBank(dto: UpsertBankAccountDto) {
    if (dto.isDefault) {
      await this.prisma.bankAccount.updateMany({ data: { isDefault: false } });
    }
    return this.prisma.bankAccount.create({ data: dto });
  }

  async updateBank(id: string, dto: UpsertBankAccountDto) {
    const existing = await this.prisma.bankAccount.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Bank account not found');
    if (dto.isDefault) {
      await this.prisma.bankAccount.updateMany({ data: { isDefault: false } });
    }
    return this.prisma.bankAccount.update({ where: { id }, data: dto });
  }

  async removeBank(id: string) {
    await this.prisma.bankAccount.delete({ where: { id } });
    return { success: true };
  }

  listWallets() {
    return this.prisma.walletAccount.findMany({ orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }] });
  }

  async getWallet(id: string) {
    const wallet = await this.prisma.walletAccount.findUnique({ where: { id } });
    if (!wallet) throw new NotFoundException('Wallet account not found');
    return wallet;
  }

  async createWallet(dto: UpsertWalletAccountDto) {
    if (dto.isDefault) {
      await this.prisma.walletAccount.updateMany({ data: { isDefault: false } });
    }
    return this.prisma.walletAccount.create({ data: dto });
  }

  async updateWallet(id: string, dto: UpsertWalletAccountDto) {
    const existing = await this.prisma.walletAccount.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Wallet account not found');
    if (dto.isDefault) {
      await this.prisma.walletAccount.updateMany({ data: { isDefault: false } });
    }
    return this.prisma.walletAccount.update({ where: { id }, data: dto });
  }

  async removeWallet(id: string) {
    await this.prisma.walletAccount.delete({ where: { id } });
    return { success: true };
  }

  toRow(
    p: {
      id: string;
      publicId: string;
      amountCents: number;
      method: PaymentMethod;
      purpose: PaymentPurpose;
      status: PaymentStatus;
      paidAt: Date | null;
      createdAt: Date;
      user: {
        id: string;
        publicId: string;
        memberCode: string;
        name: string;
        email: string | null;
        phone: string | null;
        countryCode: string;
        city: string | null;
      };
    },
    sn: number,
  ) {
    return {
      sn,
      id: p.id,
      publicId: p.user.publicId,
      transId: p.publicId,
      userId: p.user.id,
      userName: p.user.name,
      email: p.user.email,
      phone: p.user.phone,
      memberId: p.user.memberCode,
      countryCode: p.user.countryCode,
      city: p.user.city,
      amountCents: p.amountCents,
      method: p.method,
      purpose: p.purpose,
      status: p.status,
      date: p.paidAt ?? p.createdAt,
    };
  }
}

function slugWalletMethod(name: string) {
  const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return slug || 'wallet';
}
