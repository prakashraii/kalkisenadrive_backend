import { Injectable, NotFoundException } from '@nestjs/common';
import { DonationType, Prisma } from '@prisma/client';
import { PaginationQueryDto, paginateMeta, skipTake } from '../common/dto/pagination.dto';
import { dateRange } from '../common/ids';
import { PaymentsService } from '../payments/payments.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateDonationDto } from './dto/create-donation.dto';

@Injectable()
export class DonationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
  ) {}

  async list(query: PaginationQueryDto & { type?: string }) {
    const { page, limit, skip } = skipTake(query);
    const where: Prisma.DonationWhereInput = {};
    if (query.type && query.type in DonationType) where.type = query.type as DonationType;
    if (query.status) where.payment = { status: query.status as never };
    if (query.country) where.user = { countryCode: query.country };
    const createdAt = dateRange(query.from, query.to);
    if (createdAt) where.createdAt = createdAt;
    if (query.search) {
      const q = query.search;
      where.OR = [
        { user: { name: { contains: q, mode: 'insensitive' } } },
        { user: { phone: { contains: q } } },
        { user: { email: { contains: q, mode: 'insensitive' } } },
        { user: { memberCode: { contains: q, mode: 'insensitive' } } },
        { user: { publicId: { contains: q, mode: 'insensitive' } } },
        { user: { city: { contains: q, mode: 'insensitive' } } },
        { payment: { publicId: { contains: q, mode: 'insensitive' } } },
      ];
    }
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.donation.count({ where }),
      this.prisma.donation.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { user: true, payment: true },
      }),
    ]);
    return {
      data: rows.map((d, i) => ({
        ...this.payments.toRow({ ...d.payment, user: d.user }, skip + i + 1),
        donationId: d.id,
        type: d.type,
        note: d.note,
      })),
      meta: paginateMeta(total, page, limit),
    };
  }

  async stats(type?: string) {
    const where: Prisma.DonationWhereInput = {};
    if (type && type in DonationType) where.type = type as DonationType;
    const [approved, donorGroups, totalAppUsers] = await Promise.all([
      this.prisma.donation.findMany({
        where: { ...where, payment: { status: 'APPROVED' } },
        include: { payment: { select: { amountCents: true } } },
      }),
      this.prisma.donation.groupBy({ by: ['userId'], where }),
      this.prisma.appUser.count(),
    ]);
    return {
      totalCents: approved.reduce((sum, d) => sum + d.payment.amountCents, 0),
      donorCount: donorGroups.length,
      totalUsers: totalAppUsers,
    };
  }

  async get(id: string) {
    const d = await this.prisma.donation.findUnique({
      where: { id },
      include: { user: true, payment: true },
    });
    if (!d) throw new NotFoundException('Donation not found');
    return { ...this.payments.toRow({ ...d.payment, user: d.user }, 1), donationId: d.id, type: d.type, note: d.note };
  }

  create(dto: CreateDonationDto) {
    return this.prisma.$transaction(async (tx) => {
      const payment = await this.payments.record(tx, {
        userId: dto.userId,
        amountCents: dto.amountCents,
        method: dto.method,
        purpose: 'DONATION',
      });
      return tx.donation.create({
        data: { userId: dto.userId, type: dto.type, paymentId: payment.id, note: dto.note },
        include: { user: true, payment: true },
      });
    });
  }

  async approve(id: string) {
    const d = await this.prisma.donation.findUnique({ where: { id } });
    if (!d) throw new NotFoundException('Donation not found');
    return this.payments.approve(d.paymentId);
  }

  async reject(id: string) {
    const d = await this.prisma.donation.findUnique({ where: { id } });
    if (!d) throw new NotFoundException('Donation not found');
    return this.payments.reject(d.paymentId);
  }
}
