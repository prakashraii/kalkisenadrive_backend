import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AccountStatus, Prisma } from '@prisma/client';
import { PaginationQueryDto, paginateMeta, skipTake } from '../common/dto/pagination.dto';
import { dateRange, padId } from '../common/ids';
import { nameFields } from '../common/name';
import { PrismaService } from '../prisma/prisma.service';
import { UpsertUserDto } from './dto/upsert-user.dto';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: PaginationQueryDto) {
    const { page, limit, skip } = skipTake(query);
    const where: Prisma.AppUserWhereInput = {};
    if (query.search) {
      const q = query.search;
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { publicId: { contains: q, mode: 'insensitive' } },
        { memberCode: { contains: q, mode: 'insensitive' } },
        { phone: { contains: q } },
        { email: { contains: q, mode: 'insensitive' } },
        { city: { contains: q, mode: 'insensitive' } },
      ];
    }
    if (query.status && query.status in AccountStatus) where.status = query.status as AccountStatus;
    if (query.country) where.countryCode = query.country;
    if (query.segment === 'buyers') where.bookOrders = { some: {} };
    const createdAt = dateRange(query.from, query.to);
    if (createdAt) where.createdAt = createdAt;
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.appUser.count({ where }),
      this.prisma.appUser.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { _count: { select: { donations: true, memberships: true } } },
      }),
    ]);
    return {
      data: rows.map((u, i) => ({
        sn: skip + i + 1,
        id: u.id,
        publicId: u.publicId,
        memberCode: u.memberCode,
        name: u.name,
        email: u.email,
        phone: u.phone,
        countryCode: u.countryCode,
        city: u.city,
        status: u.status,
        donations: u._count.donations,
        memberships: u._count.memberships,
        createdAt: u.createdAt,
      })),
      meta: paginateMeta(total, page, limit),
    };
  }

  async get(id: string) {
    const user = await this.prisma.appUser.findUnique({
      where: { id },
      include: {
        wallet: true,
        memberships: { include: { plan: true }, orderBy: { createdAt: 'desc' } },
        driverRegistrations: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async create(dto: UpsertUserDto) {
    const count = await this.prisma.appUser.count();
    try {
      return await this.prisma.appUser.create({
        data: {
          ...dto,
          ...nameFields(dto.name),
          email: dto.email?.toLowerCase(),
          publicId: String(10001 + count),
          memberCode: padId('K', 1000 + count),
          wallet: { create: { balanceCents: 0 } },
        },
      });
    } catch (err) {
      this.rethrowUnique(err);
    }
  }

  async update(id: string, dto: UpsertUserDto) {
    await this.get(id);
    try {
      return await this.prisma.appUser.update({
        where: { id },
        data: {
          ...dto,
          ...nameFields(dto.name),
          email: dto.email?.toLowerCase(),
        },
      });
    } catch (err) {
      this.rethrowUnique(err);
    }
  }

  private rethrowUnique(err: unknown): never {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new ConflictException('Email or phone is already in use');
    }
    throw err;
  }

  async remove(id: string) {
    await this.get(id);
    await this.prisma.appUser.delete({ where: { id } });
    return { success: true };
  }
}
