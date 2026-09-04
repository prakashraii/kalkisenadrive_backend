import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, PushAudience } from '@prisma/client';
import { mkdir, writeFile } from 'fs/promises';
import { extname, join } from 'path';
import { PaginationQueryDto, paginateMeta, skipTake } from '../common/dto/pagination.dto';
import { PrismaService } from '../prisma/prisma.service';
import { UpsertPushDto } from './dto/notification.dto';
import {
  bookOrderRow,
  donationRow,
  isFeedType,
  matchesSearch,
  membershipRow,
  pushRow,
  sortAndPage,
  type FeedRow,
} from './notification-feed';

type MemoryFile = {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
};

const IMAGE_EXTS = ['.jpg', '.jpeg', '.png', '.webp', '.gif'];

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

  async createCampaign(dto: UpsertPushDto, image?: MemoryFile) {
    const scheduledAt = dto.scheduledAt ? new Date(dto.scheduledAt) : null;
    const campaign = await this.prisma.pushCampaign.create({
      data: {
        title: dto.title,
        body: dto.body,
        audience: dto.audience ?? PushAudience.ALL,
        language: dto.language || 'en',
        linkType: dto.linkType || 'NONE',
        linkTarget: dto.linkTarget || null,
        imageUrl: dto.imageUrl || null,
        scheduledAt,
      },
    });
    if (!image?.buffer?.length) return campaign;
    const imageUrl = await this.saveImage(campaign.id, image);
    return this.prisma.pushCampaign.update({ where: { id: campaign.id }, data: { imageUrl } });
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
    const unread = await this.prisma.adminNotification.count({ where: { ...where, readAt: null } });
    const createdAt = query.from ? { gte: new Date(query.from) } : undefined;
    const type = query.type?.toUpperCase();
    const want = (value: string) => !type || (isFeedType(type) && type === value);

    // ponytail: O(n) merge of 4 tables; switch to SQL UNION when this page is slow.
    const [donations, memberships, orders, campaigns] = await Promise.all([
      want('DONATION')
        ? this.prisma.donation.findMany({
            where: createdAt ? { createdAt } : undefined,
            include: { user: true, payment: true },
          })
        : Promise.resolve([]),
      want('MEMBERSHIP')
        ? this.prisma.membership.findMany({
            where: createdAt ? { createdAt } : undefined,
            include: { user: true, plan: true, payment: true },
          })
        : Promise.resolve([]),
      want('BOOK_PURCHASE')
        ? this.prisma.bookOrder.findMany({
            where: createdAt ? { createdAt } : undefined,
            include: { user: true, payment: true, items: true },
          })
        : Promise.resolve([]),
      want('PUSH')
        ? this.prisma.pushCampaign.findMany({
            where: createdAt ? { createdAt } : undefined,
          })
        : Promise.resolve([]),
    ]);

    const rows: FeedRow[] = [
      ...donations.map(donationRow),
      ...memberships.map(membershipRow),
      ...orders.map(bookOrderRow),
      ...campaigns.map(pushRow),
    ];
    const filtered = query.search ? rows.filter((row) => matchesSearch(row, query.search!)) : rows;
    const paged = sortAndPage(filtered, page, limit);
    return {
      unread,
      data: paged.rows.map((row, i) => ({
        sn: skip + i + 1,
        ...row,
        createdAt: row.createdAt.toISOString(),
      })),
      meta: paginateMeta(paged.total, page, limit),
    };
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

  private async saveImage(id: string, file: MemoryFile) {
    const ext = extname(file.originalname).toLowerCase() || (file.mimetype === 'image/png' ? '.png' : '.jpg');
    if (!IMAGE_EXTS.includes(ext)) {
      throw new BadRequestException('Image must be a JPG, PNG, WebP or GIF file');
    }
    const dir = join(process.cwd(), 'uploads', 'push', id);
    await mkdir(dir, { recursive: true });
    const storedName = `image${ext}`;
    await writeFile(join(dir, storedName), file.buffer);
    return `/uploads/push/${id}/${storedName}`;
  }
}
