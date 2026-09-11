import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DriverDocumentKind, Prisma } from '@prisma/client';
import { mkdir, writeFile } from 'fs/promises';
import { extname, join } from 'path';
import { PaginationQueryDto, paginateMeta, skipTake } from '../common/dto/pagination.dto';
import { dateRange, padId } from '../common/ids';
import { PrismaService } from '../prisma/prisma.service';
import { UpsertDriverDto } from './dto/upsert-driver.dto';

const DOCUMENT_KINDS = new Set<string>(Object.values(DriverDocumentKind));

type UploadedFile = {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
};

@Injectable()
export class DriversService {
  constructor(private readonly prisma: PrismaService) {}

  async stats() {
    const [total, accepted, rejected] = await Promise.all([
      this.prisma.driverRegistration.count(),
      this.prisma.driverRegistration.count({ where: { status: 'APPROVED' } }),
      this.prisma.driverRegistration.count({ where: { status: 'REJECTED' } }),
    ]);
    return { total, accepted, rejected };
  }

  async list(query: PaginationQueryDto) {
    const { page, limit, skip } = skipTake(query);
    const where: Prisma.DriverRegistrationWhereInput = {};
    if (query.status) where.status = query.status as never;
    if (query.country) where.countryCode = query.country;
    const createdAt = dateRange(query.from, query.to);
    if (createdAt) where.createdAt = createdAt;
    if (query.search) {
      const q = query.search;
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { phone: { contains: q } },
        { publicId: { contains: q, mode: 'insensitive' } },
        { vehicleNumber: { contains: q, mode: 'insensitive' } },
        { licenseNumber: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
        { city: { contains: q, mode: 'insensitive' } },
      ];
    }
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.driverRegistration.count({ where }),
      this.prisma.driverRegistration.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { user: { select: { id: true, memberCode: true } } },
      }),
    ]);
    return {
      data: rows.map((r, i) => ({
        sn: skip + i + 1,
        ...r,
        memberCode: r.user?.memberCode ?? null,
      })),
      meta: paginateMeta(total, page, limit),
    };
  }

  async get(id: string) {
    const row = await this.prisma.driverRegistration.findUnique({
      where: { id },
      include: { user: true, documents: true },
    });
    if (!row) throw new NotFoundException('Driver registration not found');
    return row;
  }

  async create(dto: UpsertDriverDto) {
    const { memberCode, ...data } = dto;
    const userId = await this.resolveUserId(memberCode, data.userId);
    const count = await this.prisma.driverRegistration.count();
    return this.prisma.driverRegistration.create({
      data: { ...data, userId, publicId: padId('DR', 1001 + count) },
      include: { user: true, documents: true },
    });
  }

  async update(id: string, dto: UpsertDriverDto) {
    await this.get(id);
    const { memberCode, ...data } = dto;
    const userId = await this.resolveUserId(memberCode, data.userId);
    return this.prisma.driverRegistration.update({
      where: { id },
      data: userId !== undefined ? { ...data, userId } : data,
      include: { user: true, documents: true },
    });
  }

  private async resolveUserId(memberCode?: string, userId?: string) {
    const code = memberCode?.trim();
    if (!code) return userId;
    const user = await this.prisma.appUser.findFirst({
      where: { memberCode: { equals: code, mode: 'insensitive' } },
      select: { id: true },
    });
    if (!user) throw new BadRequestException('Member ID not found');
    return user.id;
  }

  async review(id: string, status: 'APPROVED' | 'REJECTED') {
    await this.get(id);
    return this.prisma.driverRegistration.update({
      where: { id },
      data: { status, reviewedAt: new Date() },
      include: { user: true, documents: true },
    });
  }

  async uploadDocument(id: string, kind: string, file?: UploadedFile) {
    if (!file?.buffer?.length) throw new BadRequestException('File is required');
    if (!DOCUMENT_KINDS.has(kind)) throw new BadRequestException('Invalid document kind');
    await this.get(id);

    const ext = extname(file.originalname).toLowerCase() || mimeExt(file.mimetype);
    if (!['.jpg', '.jpeg', '.png', '.webp', '.gif', '.pdf'].includes(ext)) {
      throw new BadRequestException('Only images and PDF files are allowed');
    }

    const dir = join(process.cwd(), 'uploads', 'drivers', id);
    await mkdir(dir, { recursive: true });
    const storedName = `${kind}${ext}`;
    await writeFile(join(dir, storedName), file.buffer);
    const fileUrl = `/uploads/drivers/${id}/${storedName}`;

    return this.prisma.driverDocument.upsert({
      where: { driverRegistrationId_kind: { driverRegistrationId: id, kind: kind as DriverDocumentKind } },
      create: {
        driverRegistrationId: id,
        kind: kind as DriverDocumentKind,
        fileUrl,
        fileName: file.originalname,
      },
      update: { fileUrl, fileName: file.originalname },
    });
  }
}

function mimeExt(mime: string) {
  if (mime === 'application/pdf') return '.pdf';
  if (mime === 'image/png') return '.png';
  if (mime === 'image/webp') return '.webp';
  if (mime === 'image/gif') return '.gif';
  return '.jpg';
}
