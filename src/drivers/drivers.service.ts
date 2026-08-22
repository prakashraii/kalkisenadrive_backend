import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PaginationQueryDto, paginateMeta, skipTake } from '../common/dto/pagination.dto';
import { dateRange, padId } from '../common/ids';
import { PrismaService } from '../prisma/prisma.service';
import { UpsertDriverDto } from './dto/upsert-driver.dto';

@Injectable()
export class DriversService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: PaginationQueryDto) {
    const { page, limit, skip } = skipTake(query);
    const where: Prisma.DriverRegistrationWhereInput = {};
    if (query.status) where.status = query.status as never;
    if (query.country) where.countryCode = query.country;
    const createdAt = dateRange(query.from, query.to);
    if (createdAt) where.createdAt = createdAt;
    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { phone: { contains: query.search } },
        { publicId: { contains: query.search, mode: 'insensitive' } },
        { vehicleNumber: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.driverRegistration.count({ where }),
      this.prisma.driverRegistration.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    return { data: rows.map((r, i) => ({ sn: skip + i + 1, ...r })), meta: paginateMeta(total, page, limit) };
  }

  async get(id: string) {
    const row = await this.prisma.driverRegistration.findUnique({ where: { id }, include: { user: true } });
    if (!row) throw new NotFoundException('Driver registration not found');
    return row;
  }

  async create(dto: UpsertDriverDto) {
    const count = await this.prisma.driverRegistration.count();
    return this.prisma.driverRegistration.create({
      data: { ...dto, publicId: padId('DR', 1001 + count) },
    });
  }

  async update(id: string, dto: UpsertDriverDto) {
    await this.get(id);
    return this.prisma.driverRegistration.update({ where: { id }, data: dto });
  }

  async review(id: string, status: 'APPROVED' | 'REJECTED') {
    await this.get(id);
    return this.prisma.driverRegistration.update({
      where: { id },
      data: { status, reviewedAt: new Date() },
    });
  }
}
