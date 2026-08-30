import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { PaymentsService } from '../payments/payments.service';
import { BooksService } from '../books/books.service';
import { DriversService } from '../drivers/drivers.service';
import { padId } from '../common/ids';
import {
  AppBookOrderDto,
  AppDonateDto,
  AppDriverApplyDto,
  AppMembershipDto,
  AppRateBookDto,
  WalletTopupDto,
} from './dto/app-user.dto';
import { PaginationQueryDto } from '../common/dto/pagination.dto';

type UploadedFile = {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
};

@Injectable()
export class AppUserService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
    private readonly booksService: BooksService,
    private readonly config: ConfigService,
    private readonly drivers: DriversService,
  ) {}

  async home() {
    const [featuredVideo, services, paymentMethods] = await Promise.all([
      this.featuredVideo(),
      this.serviceBooks(),
      Promise.resolve(this.payments.getAppPaymentMethods()),
    ]);
    return {
      actions: [
        { key: 'DONATE_DOCTOR', title: 'Donate Doctors', type: 'DOCTOR' },
        { key: 'DONATE_DOWRY', title: 'Donate abolish dowry', type: 'DOWRY' },
        { key: 'RESEARCH', title: 'Join kalkiism Research', href: 'membership-plans' },
        { key: 'DRIVER', title: 'Become A Driver', href: 'driver-registrations' },
      ],
      featuredVideo,
      share: {
        title: this.config.get<string>('APP_SHARE_TITLE') ?? 'Kalki Sena Drive',
        text:
          this.config.get<string>('APP_SHARE_TEXT') ??
          'Share the Kalki Sena Drive app with your community.',
        url: this.config.get<string>('APP_SHARE_URL') ?? 'https://kalkisenadrive.webstudiomatrix.com',
      },
      sos: {
        enabled: (this.config.get<string>('SOS_ENABLED') ?? 'true') !== 'false',
        emergencyPhone: this.config.get<string>('SOS_EMERGENCY_PHONE') ?? '100',
      },
      services,
      paymentMethods: paymentMethods.data,
    };
  }

  async donate(userId: string, dto: AppDonateDto) {
    const donation = await this.prisma.$transaction(async (tx) => {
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
    return this.payments.withCheckout(donation);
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
    const membership = await this.prisma.$transaction(async (tx) => {
      const payment = await this.payments.record(tx, {
        userId,
        amountCents: plan.priceCents,
        method: dto.method,
        purpose: 'MEMBERSHIP',
      });
      return tx.membership.create({
        data: {
          userId,
          planId: plan.id,
          paymentId: payment.id,
          startedAt,
          expiresAt,
          status: payment.status === 'APPROVED' ? 'ACTIVE' : 'PENDING',
        },
        include: { plan: true, payment: true },
      });
    });
    return this.payments.withCheckout(membership);
  }

  myMemberships(userId: string) {
    return this.prisma.membership.findMany({
      where: { userId },
      include: { plan: true, payment: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  listBooks(query: PaginationQueryDto, userId: string) {
    return this.booksService.listBooks(query, userId);
  }

  getBook(id: string, userId: string) {
    return this.booksService.getBook(id, userId);
  }

  rateBook(userId: string, bookId: string, dto: AppRateBookDto) {
    return this.booksService.rateBook(userId, bookId, dto);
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

  async enrollClinic(userId: string, clinicId: string) {
    const clinic = await this.prisma.clinic.findFirst({
      where: { id: clinicId, deletedAt: null, status: 'ACTIVE' },
    });
    if (!clinic) throw new NotFoundException('Clinic not found');
    const membership = await this.prisma.membership.findFirst({
      where: { userId, status: 'ACTIVE', expiresAt: { gt: new Date() } },
    });
    if (!membership) {
      throw new BadRequestException('An active membership is required to enroll in a clinic');
    }
    return this.prisma.clinicMember.upsert({
      where: { userId_clinicId: { userId, clinicId } },
      create: { userId, clinicId },
      update: { status: 'ACTIVE' },
    });
  }

  async applyDriver(userId: string, dto: AppDriverApplyDto) {
    const user = await this.prisma.appUser.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const phone = dto.phone ?? user.phone;
    if (!phone) throw new BadRequestException('Phone number is required to apply as a driver');

    const existing = await this.prisma.driverRegistration.findFirst({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
    if (existing?.status === 'APPROVED') {
      throw new BadRequestException('You are already an approved driver');
    }

    if (dto.phone && dto.phone !== user.phone) {
      const taken = await this.prisma.appUser.findFirst({
        where: { phone: dto.phone, id: { not: userId } },
      });
      if (taken) throw new ConflictException('Phone number is already in use');
      await this.prisma.appUser.update({
        where: { id: userId },
        data: { phone: dto.phone },
      });
    }

    const data = {
      name: dto.name,
      phone,
      email: user.email,
      licenseNumber: dto.licenseNumber,
      vehicleType: dto.vehicleType,
      vehicleNumber: dto.vehicleNumber,
      vehicleModel: dto.vehicleModel,
      vehicleColor: dto.vehicleColor,
      vehicleYear: dto.vehicleYear,
      insuranceNumber: dto.insuranceNumber,
      city: dto.city ?? user.city,
      countryCode: user.countryCode,
      status: 'PENDING' as const,
      reviewedAt: null,
    };

    if (existing) {
      return this.prisma.driverRegistration.update({
        where: { id: existing.id },
        data,
        include: { documents: true },
      });
    }

    const count = await this.prisma.driverRegistration.count();
    return this.prisma.driverRegistration.create({
      data: {
        ...data,
        publicId: padId('DR', 1001 + count),
        userId,
      },
      include: { documents: true },
    });
  }

  myDriverRegistration(userId: string) {
    return this.prisma.driverRegistration.findFirst({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: { documents: true },
    });
  }

  async uploadDriverDocument(userId: string, kind: string, file?: UploadedFile) {
    const registration = await this.prisma.driverRegistration.findFirst({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
    if (!registration) throw new NotFoundException('Driver registration not found');
    if (registration.status === 'APPROVED') {
      throw new BadRequestException('Approved registrations cannot be updated');
    }
    return this.drivers.uploadDocument(registration.id, kind, file);
  }

  videos() {
    return this.prisma.video.findMany({
      where: { deletedAt: null, published: true },
      orderBy: [{ isFeatured: 'desc' }, { sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
  }

  paymentMethods() {
    return this.payments.getAppPaymentMethods();
  }

  async wallet(userId: string) {
    const wallet = await this.prisma.wallet.findUnique({
      where: { userId },
      include: { transactions: { orderBy: { createdAt: 'desc' }, take: 50 } },
    });
    if (!wallet) throw new NotFoundException('Wallet not found');
    return wallet;
  }

  async topup(userId: string, dto: WalletTopupDto) {
    if (dto.method === 'WALLET') {
      throw new BadRequestException('Top up with eSewa or Khalti');
    }
    const payment = await this.prisma.$transaction(async (tx) => {
      return this.payments.record(tx, {
        userId,
        amountCents: dto.amountCents,
        method: dto.method,
        purpose: 'WALLET_TOPUP',
      });
    });
    return this.payments.withCheckout(payment);
  }

  private async featuredVideo() {
    const featured = await this.prisma.video.findFirst({
      where: { deletedAt: null, published: true, isFeatured: true },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
    if (featured) return featured;
    return this.prisma.video.findFirst({
      where: { deletedAt: null, published: true },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
  }

  private async serviceBooks() {
    const books = await this.prisma.book.findMany({
      where: { deletedAt: null, offerKind: { in: ['VALLEY_CLINIC', 'SPONSOR_GENZ'] } },
      orderBy: { createdAt: 'asc' },
    });
    const byKind = Object.fromEntries(books.map((b) => [b.offerKind, b]));
    return [
      {
        key: 'VALLEY_CLINIC',
        title: 'Buy book get 2 year free clinic (valley only)',
        region: 'INSIDE_VALLEY',
        book: byKind.VALLEY_CLINIC ?? null,
      },
      {
        key: 'SPONSOR_GENZ',
        title: 'Buy book to sponsor Gen Z (people out of valley)',
        region: 'OUTSIDE_VALLEY',
        book: byKind.SPONSOR_GENZ ?? null,
      },
    ];
  }
}
