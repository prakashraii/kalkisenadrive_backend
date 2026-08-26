import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PaymentsService } from '../payments/payments.service';
import { BooksService } from '../books/books.service';
import { padId } from '../common/ids';
import {
  AppBookOrderDto,
  AppDonateDto,
  AppDriverApplyDto,
  AppMembershipDto,
  WalletTopupDto,
} from './dto/app-user.dto';
import { PaginationQueryDto } from '../common/dto/pagination.dto';

@Injectable()
export class AppUserService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
    private readonly booksService: BooksService,
  ) {}

  donate(userId: string, dto: AppDonateDto) {
    return this.prisma.$transaction(async (tx) => {
      const payment = await this.payments.record(tx, {
        userId,
        amountCents: dto.amountCents,
        method: dto.method,
        purpose: 'DONATION',
      });
      return tx.donation.create({
        data: { userId, type: dto.type, paymentId: payment.id, note: dto.note },
        include: { payment: true },
      });
    });
  }

  plans() {
    return this.prisma.membershipPlan.findMany({ where: { isActive: true }, orderBy: { priceCents: 'asc' } });
  }

  async joinMembership(userId: string, dto: AppMembershipDto) {
    const plan = await this.prisma.membershipPlan.findUnique({ where: { id: dto.planId } });
    if (!plan || !plan.isActive) throw new NotFoundException('Plan not found');
    const startedAt = new Date();
    const expiresAt = new Date(startedAt);
    expiresAt.setMonth(expiresAt.getMonth() + plan.durationMonths);
    return this.prisma.$transaction(async (tx) => {
      const payment = await this.payments.record(tx, {
        userId,
        amountCents: plan.priceCents,
        method: dto.method,
        purpose: 'MEMBERSHIP',
      });
      return tx.membership.create({
        data: { userId, planId: plan.id, paymentId: payment.id, startedAt, expiresAt },
        include: { plan: true, payment: true },
      });
    });
  }

  myMemberships(userId: string) {
    return this.prisma.membership.findMany({
      where: { userId },
      include: { plan: true, payment: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  listBooks(query: PaginationQueryDto) {
    return this.booksService.listBooks(query);
  }

  orderBook(userId: string, dto: AppBookOrderDto) {
    return this.booksService.createOrder({ ...dto, userId, countryCode: 'NP' });
  }

  clinics() {
    return this.prisma.clinic.findMany({
      where: { deletedAt: null, status: 'ACTIVE' },
      include: { _count: { select: { members: true } } },
      orderBy: { name: 'asc' },
    });
  }

  enrollClinic(userId: string, clinicId: string) {
    return this.prisma.clinicMember.upsert({
      where: { userId_clinicId: { userId, clinicId } },
      create: { userId, clinicId },
      update: { status: 'ACTIVE' },
    });
  }

  async applyDriver(userId: string, dto: AppDriverApplyDto) {
    const user = await this.prisma.appUser.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    if (!user.phone) throw new BadRequestException('Phone number is required to apply as a driver');
    const count = await this.prisma.driverRegistration.count();
    return this.prisma.driverRegistration.create({
      data: {
        publicId: padId('DR', 1001 + count),
        userId,
        name: dto.name,
        phone: user.phone,
        email: user.email,
        licenseNumber: dto.licenseNumber,
        vehicleType: dto.vehicleType,
        vehicleNumber: dto.vehicleNumber,
        city: dto.city ?? user.city,
        countryCode: user.countryCode,
      },
    });
  }

  videos() {
    return this.prisma.video.findMany({
      where: { deletedAt: null, published: true },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
  }

  paymentMethods() {
    return this.payments.getPaymentMethods();
  }

  async wallet(userId: string) {
    const wallet = await this.prisma.wallet.findUnique({
      where: { userId },
      include: { transactions: { orderBy: { createdAt: 'desc' }, take: 50 } },
    });
    if (!wallet) throw new NotFoundException('Wallet not found');
    return wallet;
  }

  topup(userId: string, dto: WalletTopupDto) {
    return this.prisma.$transaction(async (tx) => {
      let wallet = await tx.wallet.findUnique({ where: { userId } });
      if (!wallet) wallet = await tx.wallet.create({ data: { userId, balanceCents: 0 } });
      const updated = await tx.wallet.update({
        where: { id: wallet.id },
        data: { balanceCents: { increment: dto.amountCents } },
      });
      await tx.walletTransaction.create({
        data: {
          walletId: wallet.id,
          type: 'CREDIT',
          amountCents: dto.amountCents,
          idempotencyKey: `topup-${userId}-${Date.now()}`,
          note: 'WALLET_TOPUP',
        },
      });
      return updated;
    });
  }
}
