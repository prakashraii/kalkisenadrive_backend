import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PaginationQueryDto, paginateMeta, skipTake } from '../common/dto/pagination.dto';
import { PrismaService } from '../prisma/prisma.service';
import { EnrollMemberDto, UpsertClinicDto } from './dto/clinic.dto';

@Injectable()
export class ClinicsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: PaginationQueryDto) {
    const { page, limit, skip } = skipTake(query);
    const where: Prisma.ClinicWhereInput = { deletedAt: null };
    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { city: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    if (query.status) where.status = query.status as never;
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.clinic.count({ where }),
      this.prisma.clinic.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { _count: { select: { members: true } } },
      }),
    ]);
    return {
      data: rows.map((c, i) => ({
        sn: skip + i + 1,
        ...c,
        memberCount: c._count.members,
      })),
      meta: paginateMeta(total, page, limit),
    };
  }

  async get(id: string) {
    const clinic = await this.prisma.clinic.findFirst({
      where: { id, deletedAt: null },
      include: { members: { include: { user: true } } },
    });
    if (!clinic) throw new NotFoundException('Clinic not found');
    return clinic;
  }

  create(dto: UpsertClinicDto) {
    return this.prisma.clinic.create({ data: dto });
  }

  async update(id: string, dto: UpsertClinicDto) {
    await this.get(id);
    return this.prisma.clinic.update({ where: { id }, data: dto });
  }

  async remove(id: string) {
    await this.get(id);
    await this.prisma.clinic.update({ where: { id }, data: { deletedAt: new Date(), status: 'INACTIVE' } });
    return { success: true };
  }

  async listMembers(clinicId: string, query: PaginationQueryDto) {
    await this.get(clinicId);
    const { page, limit, skip } = skipTake(query);
    const where: Prisma.ClinicMemberWhereInput = { clinicId };
    if (query.search) {
      where.user = {
        OR: [
          { name: { contains: query.search, mode: 'insensitive' } },
          { phone: { contains: query.search } },
          { memberCode: { contains: query.search, mode: 'insensitive' } },
        ],
      };
    }
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.clinicMember.count({ where }),
      this.prisma.clinicMember.findMany({
        where,
        skip,
        take: limit,
        orderBy: { enrolledAt: 'desc' },
        include: { user: true },
      }),
    ]);
    return {
      data: rows.map((m, i) => ({
        sn: skip + i + 1,
        id: m.id,
        status: m.status,
        enrolledAt: m.enrolledAt,
        user: m.user,
      })),
      meta: paginateMeta(total, page, limit),
    };
  }

  enroll(clinicId: string, dto: EnrollMemberDto) {
    return this.prisma.clinicMember.upsert({
      where: { userId_clinicId: { userId: dto.userId, clinicId } },
      create: { userId: dto.userId, clinicId, status: dto.status ?? 'ACTIVE' },
      update: { status: dto.status ?? 'ACTIVE' },
    });
  }
}
