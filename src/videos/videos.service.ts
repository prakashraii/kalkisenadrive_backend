import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { mkdir, writeFile } from 'fs/promises';
import { extname, join } from 'path';
import { PaginationQueryDto, paginateMeta, skipTake } from '../common/dto/pagination.dto';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateVideoDto, UploadVideoDto, UpsertVideoDto } from './dto/video.dto';

type MemoryFile = {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
};

const VIDEO_EXTS = ['.mp4', '.webm', '.mov', '.m4v', '.mkv'];
const IMAGE_EXTS = ['.jpg', '.jpeg', '.png', '.webp', '.gif'];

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

  listPublished() {
    return this.prisma.video.findMany({
      where: { deletedAt: null, published: true },
      orderBy: [{ isFeatured: 'desc' }, { sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async getPublished(id: string) {
    const video = await this.prisma.video.findFirst({
      where: { id, deletedAt: null, published: true },
    });
    if (!video) throw new NotFoundException('Video not found');
    return video;
  }

  create(dto: UpsertVideoDto) {
    return this.prisma.$transaction(async (tx) => {
      if (dto.isFeatured === true) {
        await tx.video.updateMany({ data: { isFeatured: false } });
      }
      return tx.video.create({
        data: {
          title: dto.title,
          description: dto.description,
          sourceUrl: dto.sourceUrl,
          thumbnailUrl: dto.thumbnailUrl,
          published: dto.published === true,
          isFeatured: dto.isFeatured === true,
          sortOrder: dto.sortOrder ?? 0,
        },
      });
    });
  }

  async update(id: string, dto: UpdateVideoDto) {
    await this.get(id);
    return this.prisma.$transaction(async (tx) => {
      if (dto.isFeatured === true) {
        await tx.video.updateMany({ where: { id: { not: id } }, data: { isFeatured: false } });
      }
      return tx.video.update({
        where: { id },
        data: {
          ...(dto.title !== undefined && { title: dto.title }),
          ...(dto.description !== undefined && { description: dto.description }),
          ...(dto.sourceUrl !== undefined && { sourceUrl: dto.sourceUrl }),
          ...(dto.thumbnailUrl !== undefined && { thumbnailUrl: dto.thumbnailUrl }),
          ...(dto.published !== undefined && { published: dto.published === true }),
          ...(dto.isFeatured !== undefined && { isFeatured: dto.isFeatured === true }),
          ...(dto.sortOrder !== undefined && { sortOrder: dto.sortOrder }),
        },
      });
    });
  }

  async remove(id: string) {
    await this.get(id);
    await this.prisma.video.update({ where: { id }, data: { deletedAt: new Date(), published: false } });
    return { success: true };
  }

  async createWithFile(dto: UploadVideoDto, file?: MemoryFile, thumbnail?: MemoryFile) {
    if (!file?.buffer?.length) throw new BadRequestException('Video file is required');
    const video = await this.prisma.video.create({
      data: {
        title: dto.title,
        description: dto.description,
        sourceUrl: 'pending',
        thumbnailUrl: dto.thumbnailUrl,
        published: dto.published === true,
        isFeatured: dto.isFeatured === true,
        sortOrder: dto.sortOrder ?? 0,
      },
    });
    if (dto.isFeatured) {
      await this.prisma.video.updateMany({ where: { id: { not: video.id } }, data: { isFeatured: false } });
    }
    try {
      const sourceUrl = await this.saveVideo(video.id, file);
      const thumbnailUrl = thumbnail ? await this.saveThumbnail(video.id, thumbnail) : dto.thumbnailUrl;
      return this.prisma.video.update({
        where: { id: video.id },
        data: { sourceUrl, thumbnailUrl },
      });
    } catch (err) {
      await this.prisma.video.delete({ where: { id: video.id } }).catch(() => undefined);
      throw err;
    }
  }

  async updateWithFile(id: string, dto: UploadVideoDto, file?: MemoryFile, thumbnail?: MemoryFile) {
    await this.get(id);
    const data: Prisma.VideoUpdateInput = {
      title: dto.title,
      description: dto.description,
      ...(dto.published !== undefined && { published: dto.published === true }),
      ...(dto.sortOrder !== undefined && { sortOrder: dto.sortOrder }),
      ...(dto.isFeatured !== undefined && { isFeatured: dto.isFeatured === true }),
    };
    if (dto.thumbnailUrl !== undefined) data.thumbnailUrl = dto.thumbnailUrl;
    if (file?.buffer?.length) data.sourceUrl = await this.saveVideo(id, file);
    if (thumbnail?.buffer?.length) data.thumbnailUrl = await this.saveThumbnail(id, thumbnail);
    if (dto.isFeatured) {
      await this.prisma.video.updateMany({ where: { id: { not: id } }, data: { isFeatured: false } });
    }
    return this.prisma.video.update({ where: { id }, data });
  }

  private async saveVideo(id: string, file: MemoryFile) {
    const ext = fileExt(file, '.mp4');
    if (!VIDEO_EXTS.includes(ext)) {
      throw new BadRequestException('Only MP4, WebM, MOV and MKV video files are allowed');
    }
    return this.writeUpload(id, `video${ext}`, file.buffer);
  }

  private async saveThumbnail(id: string, file: MemoryFile) {
    const ext = fileExt(file, '.jpg');
    if (!IMAGE_EXTS.includes(ext)) {
      throw new BadRequestException('Thumbnail must be a JPG, PNG or WebP image');
    }
    return this.writeUpload(id, `thumbnail${ext}`, file.buffer);
  }

  private async writeUpload(id: string, storedName: string, buffer: Buffer) {
    const dir = join(process.cwd(), 'uploads', 'videos', id);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, storedName), buffer);
    return `/uploads/videos/${id}/${storedName}`;
  }
}

function fileExt(file: MemoryFile, fallback: string) {
  const ext = extname(file.originalname).toLowerCase();
  if (ext) return ext;
  if (file.mimetype === 'video/webm') return '.webm';
  if (file.mimetype === 'video/quicktime') return '.mov';
  if (file.mimetype === 'video/x-matroska') return '.mkv';
  if (file.mimetype === 'image/png') return '.png';
  if (file.mimetype === 'image/webp') return '.webp';
  if (file.mimetype === 'image/gif') return '.gif';
  return fallback;
}
