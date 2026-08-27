import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PaginationQueryDto, paginateMeta, skipTake } from '../common/dto/pagination.dto';
import { PrismaService } from '../prisma/prisma.service';
import { CreateSosDto } from './dto/sos.dto';

const SOS_COOLDOWN_MS = 5 * 60 * 1000;

@Injectable()
export class SosService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, dto: CreateSosDto) {
    const recent = await this.prisma.sosAlert.findFirst({
      where: { userId, createdAt: { gte: new Date(Date.now() - SOS_COOLDOWN_MS) } },
      orderBy: { createdAt: 'desc' },
    });
    if (recent) throw new BadRequestException('Please wait before sending another SOS');
    const user = await this.prisma.appUser.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    const alert = await this.prisma.sosAlert.create({
      data: {
        userId,
        lat: dto.lat,
        lng: dto.lng,
        accuracy: dto.accuracy,
        note: dto.note,
      },
    });
    const contact = user.phone || user.email || user.memberCode;
    await this.prisma.adminNotification.create({
      data: {
        title: `SOS from ${user.name}`,
        body: `${user.name} (${contact}) at ${dto.lat.toFixed(5)}, ${dto.lng.toFixed(5)}${dto.note ? ` — ${dto.note}` : ''}`,
      },
    });
    return alert;
  }

  async list(query: PaginationQueryDto) {
    const { page, limit, skip } = skipTake(query);
    const where: Prisma.SosAlertWhereInput = {};
    if (query.status) where.status = query.status as never;
    if (query.search) {
      where.OR = [
        { user: { name: { contains: query.search, mode: 'insensitive' } } },
        { user: { phone: { contains: query.search } } },
        { user: { memberCode: { contains: query.search, mode: 'insensitive' } } },
        { note: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.sosAlert.count({ where }),
      this.prisma.sosAlert.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { user: true },
      }),
    ]);
    return {
      data: rows.map((row, i) => ({
        sn: skip + i + 1,
        id: row.id,
        lat: row.lat,
        lng: row.lng,
        accuracy: row.accuracy,
        note: row.note,
        status: row.status,
        ackedAt: row.ackedAt,
        createdAt: row.createdAt,
        userId: row.user.id,
        userName: row.user.name,
        phone: row.user.phone,
        email: row.user.email,
        memberId: row.user.memberCode,
      })),
      meta: paginateMeta(total, page, limit),
    };
  }

  async ack(id: string) {
    const alert = await this.prisma.sosAlert.findUnique({ where: { id } });
    if (!alert) throw new NotFoundException('SOS alert not found');
    if (alert.status !== 'OPEN') throw new BadRequestException('Only open SOS alerts can be acknowledged');
    return this.prisma.sosAlert.update({
      where: { id },
      data: { status: 'ACKED', ackedAt: new Date() },
    });
  }
}
