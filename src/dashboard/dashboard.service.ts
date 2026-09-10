import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PaymentsService } from '../payments/payments.service';
import { PaginationQueryDto, paginateMeta, skipTake } from '../common/dto/pagination.dto';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function monthBounds() {
  const now = new Date();
  return {
    thisStart: new Date(now.getFullYear(), now.getMonth(), 1),
    lastStart: new Date(now.getFullYear(), now.getMonth() - 1, 1),
  };
}

function pctChange(current: number, previous: number) {
  if (previous === 0) return current > 0 ? 100 : 0;
  return Math.round(((current - previous) / previous) * 10) / 10;
}

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
  ) {}

  async summary() {
    const { thisStart, lastStart } = monthBounds();
    const [
      totalDonation,
      bookSell,
      totalBookOrders,
      totalBookBuyers,
      totalDriverRegistrations,
      totalClinicMembers,
      totalClinics,
      totalAppUsers,
      plans,
      doctorCents,
      dowryCents,
      insideCents,
      outsideCents,
      donatedUsers,
      memberCount,
      donatedThis,
      donatedLast,
      membersThis,
      membersLast,
      clinicsThis,
      clinicsLast,
      driversThis,
      driversLast,
    ] = await Promise.all([
      this.prisma.payment.aggregate({
        where: { purpose: 'DONATION', status: 'APPROVED' },
        _sum: { amountCents: true },
      }),
      this.prisma.payment.aggregate({
        where: { purpose: 'BOOK_ORDER', status: 'APPROVED' },
        _sum: { amountCents: true },
      }),
      this.prisma.bookOrder.count(),
      this.prisma.bookOrder
        .groupBy({ by: ['userId'] })
        .then((groups) => groups.length),
      this.prisma.driverRegistration.count(),
      this.prisma.clinicMember.count({ where: { status: 'ACTIVE' } }),
      this.prisma.clinic.count({ where: { deletedAt: null } }),
      this.prisma.appUser.count(),
      this.prisma.membershipPlan.findMany({
        include: { _count: { select: { memberships: true } } },
      }),
      this.sumDonationType('DOCTOR'),
      this.sumDonationType('DOWRY'),
      this.sumBookRegion('INSIDE_VALLEY'),
      this.sumBookRegion('OUTSIDE_VALLEY'),
      this.uniqueUsers('donation'),
      this.uniqueUsers('membership'),
      this.uniqueUsers('donation', { gte: thisStart }),
      this.uniqueUsers('donation', { gte: lastStart, lt: thisStart }),
      this.uniqueUsers('membership', { gte: thisStart }),
      this.uniqueUsers('membership', { gte: lastStart, lt: thisStart }),
      this.prisma.clinic.count({ where: { deletedAt: null, createdAt: { gte: thisStart } } }),
      this.prisma.clinic.count({ where: { deletedAt: null, createdAt: { gte: lastStart, lt: thisStart } } }),
      this.prisma.driverRegistration.count({ where: { createdAt: { gte: thisStart } } }),
      this.prisma.driverRegistration.count({ where: { createdAt: { gte: lastStart, lt: thisStart } } }),
    ]);

    const years = [new Date().getFullYear() - 2, new Date().getFullYear() - 1, new Date().getFullYear()];
    const [donationAnalytics, bookSellAnalytics] = await Promise.all([
      this.seriesByYear('DONATION', years),
      this.seriesByYear('BOOK_ORDER', years),
    ]);

    return {
      kpis: {
        totalDonationCents: totalDonation._sum.amountCents ?? 0,
        bookSellAmountCents: bookSell._sum.amountCents ?? 0,
        totalBookOrders,
        totalBookBuyers,
        totalDriverRegistrations,
        totalClinicMembers,
        doctorDonationCents: doctorCents,
        dowryDonationCents: dowryCents,
        insideValleyBookSell: insideCents,
        outsideValleyBookSell: outsideCents,
        totalClinics,
        totalAppUsers,
        donatedUsers,
        memberCount,
        donatedUsersTrend: pctChange(donatedThis, donatedLast),
        memberCountTrend: pctChange(membersThis, membersLast),
        clinicsTrend: pctChange(clinicsThis, clinicsLast),
        driversTrend: pctChange(driversThis, driversLast),
      },
      donationAnalytics: { months: MONTHS, years, series: donationAnalytics },
      bookSellAnalytics: { months: MONTHS, years, series: bookSellAnalytics },
      membershipAnalytics: plans.map((p) => ({
        name: p.name,
        code: p.code,
        count: p._count.memberships,
        value: p._count.memberships,
      })),
    };
  }

  async donatedUsers(query: PaginationQueryDto) {
    const { page, limit, skip } = skipTake(query);
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.donation.count(),
      this.prisma.donation.findMany({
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
      })),
      meta: paginateMeta(total, page, limit),
    };
  }

  async members(query: PaginationQueryDto) {
    const { page, limit, skip } = skipTake(query);
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.membership.count(),
      this.prisma.membership.findMany({
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { user: true, plan: true, payment: true },
      }),
    ]);
    return {
      data: rows.map((m, i) => {
        const payment = m.payment
          ? this.payments.toRow({ ...m.payment, user: m.user }, skip + i + 1)
          : {
              sn: skip + i + 1,
              publicId: m.user.publicId,
              transId: '—',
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
        return { ...payment, id: m.id, plan: m.plan.name };
      }),
      meta: paginateMeta(total, page, limit),
    };
  }

  private async uniqueUsers(model: 'donation' | 'membership', createdAt?: { gte?: Date; lt?: Date }) {
    const where = createdAt ? { createdAt } : undefined;
    if (model === 'donation') {
      return (await this.prisma.donation.groupBy({ by: ['userId'], where })).length;
    }
    return (await this.prisma.membership.groupBy({ by: ['userId'], where })).length;
  }

  private async sumDonationType(type: 'DOCTOR' | 'DOWRY' | 'GENERAL') {
    const rows = await this.prisma.donation.findMany({
      where: { type, payment: { status: 'APPROVED' } },
      include: { payment: true },
    });
    return rows.reduce((sum, d) => sum + d.payment.amountCents, 0);
  }

  private async sumBookRegion(region: 'INSIDE_VALLEY' | 'OUTSIDE_VALLEY') {
    const rows = await this.prisma.bookOrder.findMany({
      where: { region, payment: { status: 'APPROVED' } },
      include: { payment: true },
    });
    return rows.reduce((sum, o) => sum + o.payment.amountCents, 0);
  }

  private async seriesByYear(purpose: 'DONATION' | 'BOOK_ORDER', years: number[]) {
    const payments = await this.prisma.payment.findMany({
      where: { purpose, status: 'APPROVED' },
      select: { amountCents: true, paidAt: true, createdAt: true },
    });
    return years.map((year) => {
      const data = Array(12).fill(0);
      for (const p of payments) {
        const d = p.paidAt ?? p.createdAt;
        if (d.getFullYear() === year) data[d.getMonth()] += p.amountCents / 100;
      }
      return { year, data };
    });
  }
}
