import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PaginationQueryDto, paginateMeta, skipTake } from '../common/dto/pagination.dto';
import { PrismaService } from '../prisma/prisma.service';
import { UpsertPushDto } from './dto/notification.dto';

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async listCampaigns(query: PaginationQueryDto) {
    const { page, limit, skip } = skipTake(query);
    const where: Prisma.PushCampaignWhereInput = {};
    if (query.search) {
      where.OR = [
        { title: { contains: query.search, mode: 'insensitive' } },
        { body: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    if (query.status) where.status = query.status as never;
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.pushCampaign.count({ where }),
      this.prisma.pushCampaign.findMany({ where, skip, take: limit, orderBy: { createdAt: 'desc' } }),
    ]);
    return { data: rows.map((c, i) => ({ sn: skip + i + 1, ...c })), meta: paginateMeta(total, page, limit) };
  }

  createCampaign(dto: UpsertPushDto) {
    return this.prisma.pushCampaign.create({ data: dto });
  }

  async sendCampaign(id: string) {
    const campaign = await this.prisma.pushCampaign.findUnique({ where: { id } });
    if (!campaign) throw new NotFoundException('Campaign not found');
    const sentCount = await this.prisma.deviceToken.count();
    return this.prisma.pushCampaign.update({
      where: { id },
      data: { status: 'SENT', sentAt: new Date(), sentCount },
    });
  }

  async listAdmin(query: PaginationQueryDto, adminId?: string) {
    const { page, limit, skip } = skipTake(query);
    const where: Prisma.AdminNotificationWhereInput = {
      OR: [{ adminId: null }, ...(adminId ? [{ adminId }] : [])],
    };
    const [total, unread, rows] = await this.prisma.$transaction([
      this.prisma.adminNotification.count({ where }),
      this.prisma.adminNotification.count({ where: { ...where, readAt: null } }),
      this.prisma.adminNotification.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    return { unread, data: rows, meta: paginateMeta(total, page, limit) };
  }

  async markRead(id: string) {
    return this.prisma.adminNotification.update({ where: { id }, data: { readAt: new Date() } });
  }

  markAllRead(adminId?: string) {
    return this.prisma.adminNotification.updateMany({
      where: { readAt: null, OR: [{ adminId: null }, ...(adminId ? [{ adminId }] : [])] },
      data: { readAt: new Date() },
    });
  }
}
