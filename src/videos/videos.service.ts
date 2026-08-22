import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PaginationQueryDto, paginateMeta, skipTake } from '../common/dto/pagination.dto';
import { PrismaService } from '../prisma/prisma.service';
import { UpsertVideoDto } from './dto/video.dto';

@Injectable()
export class VideosService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: PaginationQueryDto, includeUnpublished = true) {
    const { page, limit, skip } = skipTake(query);
    const where: Prisma.VideoWhereInput = { deletedAt: null };
    if (!includeUnpublished) where.published = true;
    if (query.search) {
      where.OR = [
        { title: { contains: query.search, mode: 'insensitive' } },
        { description: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.video.count({ where }),
      this.prisma.video.findMany({ where, skip, take: limit, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }] }),
    ]);
    return { data: rows.map((v, i) => ({ sn: skip + i + 1, ...v })), meta: paginateMeta(total, page, limit) };
  }

  async get(id: string) {
    const video = await this.prisma.video.findFirst({ where: { id, deletedAt: null } });
    if (!video) throw new NotFoundException('Video not found');
    return video;
  }

  create(dto: UpsertVideoDto) {
    return this.prisma.video.create({ data: dto });
  }

  async update(id: string, dto: UpsertVideoDto) {
    await this.get(id);
    return this.prisma.video.update({ where: { id }, data: dto });
  }

  async remove(id: string) {
    await this.get(id);
    await this.prisma.video.update({ where: { id }, data: { deletedAt: new Date(), published: false } });
    return { success: true };
  }
}
