import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PaginationQueryDto, paginateMeta, skipTake } from '../common/dto/pagination.dto';
import { dateRange } from '../common/ids';
import { PaymentsService } from '../payments/payments.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateMembershipDto, UpsertPlanDto } from './dto/membership.dto';
import { HISTORY_LIMIT, toIdCard, toScanHistory } from './id-card';
import { newMembershipQrToken, parseMembershipQrPayload } from './qr';

@Injectable()
export class MembershipsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
  ) {}

  listPlans() {
    return this.prisma.membershipPlan.findMany({ orderBy: { priceCents: 'asc' } });
  }

  createPlan(dto: UpsertPlanDto) {
    return this.prisma.membershipPlan.create({ data: dto });
  }

  async updatePlan(id: string, dto: UpsertPlanDto) {
    await this.getPlan(id);
    return this.prisma.membershipPlan.update({ where: { id }, data: dto });
  }

  async getPlan(id: string) {
    const plan = await this.prisma.membershipPlan.findUnique({ where: { id } });
    if (!plan) throw new NotFoundException('Plan not found');
    return plan;
  }

  async list(query: PaginationQueryDto) {
    const { page, limit, skip } = skipTake(query);
    const where: Prisma.MembershipWhereInput = {};
    if (query.status) where.status = query.status as never;
    if (query.country) where.user = { countryCode: query.country };
    const createdAt = dateRange(query.from, query.to);
    if (createdAt) where.createdAt = createdAt;
    if (query.search) {
      const q = query.search;
      where.OR = [
        { user: { name: { contains: q, mode: 'insensitive' } } },
        { user: { memberCode: { contains: q, mode: 'insensitive' } } },
        { user: { phone: { contains: q } } },
        { user: { email: { contains: q, mode: 'insensitive' } } },
        { user: { city: { contains: q, mode: 'insensitive' } } },
        { payment: { publicId: { contains: q, mode: 'insensitive' } } },
        { plan: { name: { contains: q, mode: 'insensitive' } } },
      ];
    }
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.membership.count({ where }),
      this.prisma.membership.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { user: true, plan: true, payment: true },
      }),
    ]);
    return {
      data: rows.map((m, i) => this.toRow(m, skip + i + 1)),
      meta: paginateMeta(total, page, limit),
    };
  }

  async stats() {
    const [approved, memberGroups, totalUsers] = await Promise.all([
      this.prisma.membership.findMany({
        where: { payment: { status: 'APPROVED' } },
        include: { payment: { select: { amountCents: true } }, plan: { select: { priceCents: true } } },
      }),
      this.prisma.membership.groupBy({ by: ['userId'] }),
      this.prisma.appUser.count(),
    ]);
    return {
      totalCents: approved.reduce((sum, m) => sum + (m.payment?.amountCents ?? m.plan.priceCents), 0),
      memberCount: memberGroups.length,
      totalUsers,
    };
  }

  async get(id: string) {
    const m = await this.prisma.membership.findUnique({
      where: { id },
      include: { user: true, plan: true, payment: true },
    });
    if (!m) throw new NotFoundException('Membership not found');
    return this.toRow(m, 1);
  }

  async create(dto: CreateMembershipDto) {
    const plan = await this.getPlan(dto.planId);
    if (!plan.isActive) throw new BadRequestException('Plan is inactive');
    const startedAt = new Date();
    const expiresAt = new Date(startedAt);
    expiresAt.setMonth(expiresAt.getMonth() + plan.durationMonths);
    return this.prisma.$transaction(async (tx) => {
      const payment = await this.payments.record(tx, {
        userId: dto.userId,
        amountCents: plan.priceCents,
        method: dto.method,
        purpose: 'MEMBERSHIP',
      });
      const active = payment.status === 'APPROVED';
      const membership = await tx.membership.create({
        data: {
          userId: dto.userId,
          planId: plan.id,
          paymentId: payment.id,
          startedAt,
          expiresAt,
          status: active ? 'ACTIVE' : 'PENDING',
          qrToken: active ? newMembershipQrToken() : undefined,
        },
        include: { user: true, plan: true, payment: true },
      });
      return membership;
    });
  }

  async getIdCard(userId: string) {
    const membership = await this.findCardMembership(userId);
    if (!membership) throw new NotFoundException('Membership not found');
    const history = await this.listScanHistory(membership.userId);
    return toIdCard(membership, history);
  }

  async scan(scannerId: string, qrPayload: string) {
    const token = parseMembershipQrPayload(qrPayload);
    if (!token) throw new NotFoundException('Membership not found');
    const membership = await this.prisma.membership.findUnique({
      where: { qrToken: token },
      include: { user: true },
    });
    if (!membership) throw new NotFoundException('Membership not found');
    if (scannerId !== membership.userId) {
      await this.prisma.membershipScan.create({
        data: { membershipId: membership.id, scannedById: scannerId },
      });
    }
    const history = await this.listScanHistory(membership.userId);
    return toIdCard(membership, history);
  }

  private async findCardMembership(userId: string) {
    const now = new Date();
    const rows = await this.prisma.membership.findMany({
      where: { userId },
      include: { user: true },
      orderBy: { createdAt: 'desc' },
    });
    if (!rows.length) return null;
    return (
      rows.find((m) => m.status === 'ACTIVE' && m.expiresAt > now) ??
      rows.find((m) => m.status === 'ACTIVE') ??
      rows[0]
    );
  }

  private async listScanHistory(memberUserId: string) {
    const rows = await this.prisma.membershipScan.findMany({
      where: { membership: { userId: memberUserId } },
      include: { membership: { include: { user: { select: { memberCode: true } } } } },
      orderBy: { createdAt: 'desc' },
      take: HISTORY_LIMIT,
    });
    return toScanHistory(rows);
  }

  private toRow(
    m: Prisma.MembershipGetPayload<{ include: { user: true; plan: true; payment: true } }>,
    sn: number,
  ) {
    const payment = m.payment
      ? this.payments.toRow({ ...m.payment, user: m.user }, sn)
      : {
          sn,
          publicId: m.user.publicId,
          transId: '—',
          userId: m.user.id,
          userName: m.user.name,
          email: m.user.email,
          phone: m.user.phone,
          memberId: m.user.memberCode,
          countryCode: m.user.countryCode,
          city: m.user.city,
          amountCents: m.plan.priceCents,
          method: 'BANK',
          status: m.status,
          date: m.createdAt,
        };
    return {
      ...payment,
      id: m.id,
      plan: m.plan.name,
      planCode: m.plan.code,
      durationMonths: m.plan.durationMonths,
      startedAt: m.startedAt,
      expiresAt: m.expiresAt,
      membershipStatus: m.status,
    };
  }
}
