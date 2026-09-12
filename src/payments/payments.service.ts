import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaymentMethod, PaymentPurpose, PaymentStatus, Prisma } from '@prisma/client';
import { paginateMeta } from '../common/dto/pagination.dto';
import { dateRange, padId } from '../common/ids';
import { grantBookOrderBonus } from '../memberships/book-bonus';
import { PrismaService } from '../prisma/prisma.service';
import { PaymentQueryDto, UpsertBankAccountDto, UpsertWalletAccountDto } from './dto/payment.dto';
import { EsewaGateway } from './esewa.gateway';
import { KhaltiGateway } from './khalti.gateway';
import { paymentReturnDeepLink } from './payment-config';

export type RecordPaymentInput = {
  userId: string;
  amountCents: number;
  method: PaymentMethod;
  purpose: PaymentPurpose;
  idempotencyKey?: string;
};

export type CheckoutPayload = {
  provider: 'ESEWA' | 'KHALTI';
  paymentUrl: string | null;
  formUrl: string | null;
  formFields: Record<string, string> | null;
} | null;

const GATEWAY_MIN_CENTS = 1000;

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly esewa: EsewaGateway,
    private readonly khalti: KhaltiGateway,
  ) {}

  async list(query: PaymentQueryDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 10));
    const where: Prisma.PaymentWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.purpose) where.purpose = query.purpose;
    if (query.method === 'WALLET') {
      where.method = 'WALLET';
    } else if (query.method === 'BANK') {
      where.method = { in: ['BANK', 'ESEWA', 'KHALTI'] };
    } else if (query.method) {
      where.method = query.method;
    }
    if (query.userId) where.userId = query.userId;
    const createdAt = dateRange(query.from, query.to);
    if (createdAt) where.createdAt = createdAt;
    const and: Prisma.PaymentWhereInput[] = [];
    if (query.country) {
      and.push({ user: { is: { countryCode: query.country } } });
    }
    const search = query.search?.trim();
    if (search) {
      and.push({
        OR: [
          { publicId: { contains: search, mode: 'insensitive' } },
          { providerRef: { contains: search, mode: 'insensitive' } },
          { user: { is: { publicId: { contains: search, mode: 'insensitive' } } } },
          { user: { is: { name: { contains: search, mode: 'insensitive' } } } },
          { user: { is: { phone: { contains: search } } } },
          { user: { is: { email: { contains: search, mode: 'insensitive' } } } },
          { user: { is: { memberCode: { contains: search, mode: 'insensitive' } } } },
        ],
      });
    }
    if (and.length) where.AND = and;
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

  async getForUser(id: string, userId: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { id },
      include: { user: true, donation: true, membership: true, bookOrder: true },
    });
    if (!payment || payment.userId !== userId) throw new NotFoundException('Payment not found');
    const checkout =
      payment.status === 'PENDING' ? await this.attachCheckout(payment) : this.existingCheckout(payment);
    return { payment: this.toPublic(payment), checkout };
  }

  async approve(id: string) {
    return this.fulfill(id);
  }

  async reject(id: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { id },
      include: { bookOrder: true, membership: true },
    });
    if (!payment) throw new NotFoundException('Payment not found');
    if (payment.status !== 'PENDING') throw new BadRequestException('Only pending payments can be rejected');
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.payment.update({
        where: { id },
        data: { status: 'REJECTED' },
      });
      if (payment.bookOrder && payment.bookOrder.status === 'PENDING') {
        await tx.bookOrder.update({
          where: { id: payment.bookOrder.id },
          data: { status: 'CANCELLED' },
        });
      }
      if (payment.membership && payment.membership.status === 'PENDING') {
        await tx.membership.update({
          where: { id: payment.membership.id },
          data: { status: 'CANCELLED' },
        });
      }
      return updated;
    });
  }

  async record(tx: Prisma.TransactionClient, input: RecordPaymentInput) {
    if ((input.method === 'ESEWA' || input.method === 'KHALTI') && input.amountCents < GATEWAY_MIN_CENTS) {
      throw new BadRequestException('Minimum gateway amount is NPR 10');
    }
    if (input.method === 'ESEWA' && !this.esewa.isEnabled()) {
      throw new ServiceUnavailableException('eSewa is not configured');
    }
    if (input.method === 'KHALTI' && !this.khalti.isEnabled()) {
      throw new ServiceUnavailableException('Khalti is not configured');
    }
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
        method: input.method,
        purpose: input.purpose,
        status: 'PENDING',
        provider: input.method === 'ESEWA' || input.method === 'KHALTI' ? input.method : null,
      },
    });
  }

  async withCheckout<T extends { id?: string; payment?: { id: string } | null }>(entity: T) {
    const paymentId = entity.payment?.id ?? entity.id;
    if (!paymentId) throw new NotFoundException('Payment not found');
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { user: true },
    });
    if (!payment) throw new NotFoundException('Payment not found');
    const checkout = await this.attachCheckout(payment);
    return { ...entity, payment: this.toPublic(payment), checkout };
  }

  async attachCheckout(payment: {
    id: string;
    publicId: string;
    amountCents: number;
    method: PaymentMethod;
    purpose: PaymentPurpose;
    status: PaymentStatus;
    providerRef: string | null;
    checkoutUrl: string | null;
    user: { name: string; email: string | null; phone: string | null };
  }): Promise<CheckoutPayload> {
    if (payment.status !== 'PENDING') return this.existingCheckout(payment);
    if (payment.method === 'ESEWA') {
      const { formUrl, formFields } = this.esewa.buildForm(payment);
      await this.prisma.payment.update({
        where: { id: payment.id },
        data: { checkoutUrl: formUrl, provider: 'ESEWA' },
      });
      return { provider: 'ESEWA', paymentUrl: null, formUrl, formFields };
    }
    if (payment.method === 'KHALTI') {
      if (payment.checkoutUrl && payment.providerRef) {
        return {
          provider: 'KHALTI',
          paymentUrl: payment.checkoutUrl,
          formUrl: null,
          formFields: null,
        };
      }
      const initiated = await this.khalti.initiate({
        publicId: payment.publicId,
        amountCents: payment.amountCents,
        purpose: payment.purpose,
        customer: payment.user,
      });
      await this.prisma.payment.update({
        where: { id: payment.id },
        data: {
          provider: 'KHALTI',
          providerRef: initiated.pidx,
          checkoutUrl: initiated.payment_url,
        },
      });
      return {
        provider: 'KHALTI',
        paymentUrl: initiated.payment_url,
        formUrl: null,
        formFields: null,
      };
    }
    return null;
  }

  async handleEsewaReturn(data?: string) {
    if (!data) throw new BadRequestException('Missing eSewa data');
    const payload = this.esewa.decodeCallback(data);
    try {
      this.esewa.verifyCallback(payload);
    } catch {
      // Status API is the source of truth if the redirect signature is malformed.
    }
    const uuid = String(payload.transaction_uuid ?? '');
    const payment = await this.prisma.payment.findUnique({ where: { publicId: uuid } });
    if (!payment) throw new NotFoundException('Payment not found');
    const status = await this.esewa.status(payment.publicId, payment.amountCents);
    if (String(status.status).toUpperCase() !== 'COMPLETE') {
      if (['CANCELED', 'NOT_FOUND'].includes(String(status.status).toUpperCase()) && payment.status === 'PENDING') {
        await this.reject(payment.id).catch(() => undefined);
      }
      return { payment, redirect: paymentReturnDeepLink(this.config, payment.id, 'FAILED') };
    }
    const fulfilled = await this.fulfill(payment.id, {
      providerRef: status.refId ?? payload.transaction_code,
      returnPayload: payload,
    });
    return { payment: fulfilled, redirect: paymentReturnDeepLink(this.config, payment.id, 'APPROVED') };
  }

  async handleKhaltiReturn(pidx?: string, purchaseOrderId?: string) {
    if (!pidx && !purchaseOrderId) throw new BadRequestException('Missing Khalti pidx');
    const payment =
      (pidx ? await this.prisma.payment.findUnique({ where: { providerRef: pidx } }) : null) ??
      (purchaseOrderId
        ? await this.prisma.payment.findUnique({ where: { publicId: purchaseOrderId } })
        : null);
    if (!payment) throw new NotFoundException('Payment not found');
    const lookup = await this.khalti.lookup(pidx || payment.providerRef || '');
    if (lookup.status === 'Completed') {
      if (lookup.total_amount !== payment.amountCents) {
        throw new BadRequestException('Khalti amount mismatch');
      }
      const fulfilled = await this.fulfill(payment.id, {
        providerRef: lookup.transaction_id ?? pidx,
        returnPayload: lookup,
      });
      return { payment: fulfilled, redirect: paymentReturnDeepLink(this.config, payment.id, 'APPROVED') };
    }
    if (['User canceled', 'Expired', 'Refunded'].includes(lookup.status) && payment.status === 'PENDING') {
      await this.reject(payment.id).catch(() => undefined);
    }
    return { payment, redirect: paymentReturnDeepLink(this.config, payment.id, 'FAILED') };
  }

  async verifyForUser(id: string, userId: string) {
    const payment = await this.prisma.payment.findUnique({ where: { id } });
    if (!payment || payment.userId !== userId) throw new NotFoundException('Payment not found');
    if (payment.status === 'APPROVED') return { payment: this.toPublic(payment), checkout: null };
    if (payment.method === 'BANK' || payment.method === 'WALLET') {
      throw new ForbiddenException('This payment cannot be self-verified');
    }
    if (payment.method === 'ESEWA') {
      const status = await this.esewa.status(payment.publicId, payment.amountCents);
      if (String(status.status).toUpperCase() !== 'COMPLETE') {
        throw new BadRequestException('eSewa payment is not complete');
      }
      const fulfilled = await this.fulfill(payment.id, { providerRef: status.refId ?? undefined, returnPayload: status });
      return { payment: this.toPublic(fulfilled), checkout: null };
    }
    if (payment.method === 'KHALTI') {
      if (!payment.providerRef) throw new BadRequestException('Khalti payment has not been initiated');
      const lookup = await this.khalti.lookup(payment.providerRef);
      if (lookup.status !== 'Completed') throw new BadRequestException('Khalti payment is not complete');
      if (lookup.total_amount !== payment.amountCents) throw new BadRequestException('Khalti amount mismatch');
      const fulfilled = await this.fulfill(payment.id, {
        providerRef: lookup.transaction_id ?? payment.providerRef,
        returnPayload: lookup,
      });
      return { payment: this.toPublic(fulfilled), checkout: null };
    }
    throw new BadRequestException('Unsupported payment method');
  }

  async fulfill(id: string, extra?: { providerRef?: string | null; returnPayload?: unknown }) {
    return this.prisma.$transaction(async (tx) => {
      const pending = await tx.payment.findUnique({ where: { id } });
      if (!pending) throw new NotFoundException('Payment not found');
      const claimed = await tx.payment.updateMany({
        where: { id, status: 'PENDING' },
        data: {
          status: 'APPROVED',
          paidAt: new Date(),
          ...(extra?.providerRef && !pending.providerRef ? { providerRef: extra.providerRef } : {}),
          ...(extra?.returnPayload !== undefined
            ? { returnPayload: extra.returnPayload as Prisma.InputJsonValue }
            : {}),
        },
      });
      const payment = await tx.payment.findUnique({
        where: { id },
        include: {
          membership: { include: { plan: true } },
          bookOrder: { include: { items: true } },
        },
      });
      if (!payment) throw new NotFoundException('Payment not found');
      if (claimed.count === 0) {
        if (payment.status === 'APPROVED') return payment;
        throw new BadRequestException('Only pending payments can be approved');
      }
      if (payment.purpose === 'MEMBERSHIP' && payment.membership) {
        const now = new Date();
        const expiresAt = new Date(now);
        expiresAt.setMonth(expiresAt.getMonth() + payment.membership.plan.durationMonths);
        await tx.membership.update({
          where: { id: payment.membership.id },
          data: { status: 'ACTIVE', startedAt: now, expiresAt },
        });
      }
      if (payment.purpose === 'BOOK_ORDER' && payment.bookOrder) {
        await this.fulfillBookOrder(tx, payment.bookOrder);
      }
      if (payment.purpose === 'WALLET_TOPUP') {
        await this.creditWallet(tx, payment);
      }
      return payment;
    });
  }

  async fulfillIfApproved(
    tx: Prisma.TransactionClient,
    payment: { id: string; status: PaymentStatus; purpose: PaymentPurpose },
  ) {
    if (payment.status !== 'APPROVED') return;
    if (payment.purpose === 'BOOK_ORDER') {
      const order = await tx.bookOrder.findUnique({
        where: { paymentId: payment.id },
        include: { items: true },
      });
      if (order) await this.fulfillBookOrder(tx, order);
    }
    if (payment.purpose === 'MEMBERSHIP') {
      const membership = await tx.membership.findUnique({
        where: { paymentId: payment.id },
        include: { plan: true },
      });
      if (membership && membership.status !== 'ACTIVE') {
        const now = new Date();
        const expiresAt = new Date(now);
        expiresAt.setMonth(expiresAt.getMonth() + membership.plan.durationMonths);
        await tx.membership.update({
          where: { id: membership.id },
          data: { status: 'ACTIVE', startedAt: now, expiresAt },
        });
      }
    }
    if (payment.purpose === 'WALLET_TOPUP') {
      const row = await tx.payment.findUnique({ where: { id: payment.id } });
      if (row) await this.creditWallet(tx, row);
    }
  }

  async summary() {
    const [approved, all, bank, wallet, gateway] = await this.prisma.$transaction([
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
      this.prisma.payment.aggregate({
        where: { status: 'APPROVED', method: { in: ['ESEWA', 'KHALTI'] } },
        _sum: { amountCents: true },
      }),
    ]);
    return {
      balanceCents: approved._sum.amountCents ?? 0,
      totalTransactionCents: all._sum.amountCents ?? 0,
      bankCents: bank._sum.amountCents ?? 0,
      walletCents: wallet._sum.amountCents ?? 0,
      gatewayCents: gateway._sum.amountCents ?? 0,
    };
  }

  getAppPaymentMethods() {
    return {
      data: [
        { id: 'esewa', name: 'eSewa', type: 'gateway' as const, enabled: this.esewa.isEnabled() },
        { id: 'khalti', name: 'Khalti', type: 'gateway' as const, enabled: this.khalti.isEnabled() },
        { id: 'wallet', name: 'Wallet', type: 'wallet' as const, enabled: true },
      ],
    };
  }

  getPaymentMethods() {
    return this.getAppPaymentMethods();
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
    if (!dto.branch?.trim()) throw new BadRequestException('Branch is required');
    if (dto.isDefault) {
      await this.prisma.bankAccount.updateMany({ data: { isDefault: false } });
    }
    return this.prisma.bankAccount.create({ data: dto });
  }

  async updateBank(id: string, dto: UpsertBankAccountDto) {
    if (!dto.branch?.trim()) throw new BadRequestException('Branch is required');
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

  toPublic(p: {
    id: string;
    publicId: string;
    amountCents: number;
    method: PaymentMethod;
    purpose: PaymentPurpose;
    status: PaymentStatus;
    paidAt: Date | null;
  }) {
    return {
      id: p.id,
      publicId: p.publicId,
      amountCents: p.amountCents,
      method: p.method,
      purpose: p.purpose,
      status: p.status,
      paidAt: p.paidAt,
    };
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

  private existingCheckout(payment: {
    method: PaymentMethod;
    checkoutUrl: string | null;
  }): CheckoutPayload {
    if (payment.method === 'ESEWA' && payment.checkoutUrl) {
      return { provider: 'ESEWA', paymentUrl: null, formUrl: payment.checkoutUrl, formFields: null };
    }
    if (payment.method === 'KHALTI' && payment.checkoutUrl) {
      return { provider: 'KHALTI', paymentUrl: payment.checkoutUrl, formUrl: null, formFields: null };
    }
    return null;
  }

  private async fulfillBookOrder(
    tx: Prisma.TransactionClient,
    order: {
      id: string;
      userId: string;
      region: 'INSIDE_VALLEY' | 'OUTSIDE_VALLEY';
      status: string;
      membershipGrantedAt: Date | null;
      items: { bookId: string; qty: number }[];
    },
  ) {
    if (order.status !== 'APPROVED') {
      await tx.bookOrder.update({ where: { id: order.id }, data: { status: 'APPROVED' } });
    }
    if (order.status === 'PENDING') {
      for (const item of order.items) {
        const book = await tx.book.findUnique({ where: { id: item.bookId } });
        if (!book) continue;
        if (book.type === 'PHYSICAL') {
          if (book.stock < item.qty) throw new BadRequestException('Insufficient stock');
          await tx.book.update({
            where: { id: book.id },
            data: {
              stock: { decrement: item.qty },
              status: book.stock - item.qty <= 0 ? 'OUT_OF_STOCK' : book.status,
            },
          });
        }
      }
    }
    if (order.region === 'INSIDE_VALLEY') {
      await grantBookOrderBonus(tx, order);
    }
  }

  private async creditWallet(
    tx: Prisma.TransactionClient,
    payment: { id: string; userId: string; amountCents: number },
  ) {
    const existing = await tx.walletTransaction.findUnique({
      where: { idempotencyKey: `topup-${payment.id}` },
    });
    if (existing) return;
    let wallet = await tx.wallet.findUnique({ where: { userId: payment.userId } });
    if (!wallet) wallet = await tx.wallet.create({ data: { userId: payment.userId, balanceCents: 0 } });
    await tx.wallet.update({
      where: { id: wallet.id },
      data: { balanceCents: { increment: payment.amountCents } },
    });
    await tx.walletTransaction.create({
      data: {
        walletId: wallet.id,
        type: 'CREDIT',
        amountCents: payment.amountCents,
        paymentId: payment.id,
        idempotencyKey: `topup-${payment.id}`,
        note: 'WALLET_TOPUP',
      },
    });
  }
}
