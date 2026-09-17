import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { AccountStatus, Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { hashToken } from '../common/crypto';
import { PaginationQueryDto, paginateMeta, skipTake } from '../common/dto/pagination.dto';
import { padId } from '../common/ids';
import { AuthService } from '../auth/auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateDoctorDto, DoctorLoginDto, UpdateDoctorDto } from './dto/doctor.dto';

const BCRYPT_ROUNDS = 10;

const doctorInclude = { clinic: true } satisfies Prisma.DoctorInclude;

@Injectable()
export class DoctorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {}

  async list(query: PaginationQueryDto) {
    const { page, limit, skip } = skipTake(query);
    const where: Prisma.DoctorWhereInput = {};
    if (query.clinicId) where.clinicId = query.clinicId;
    if (query.status && query.status in AccountStatus) where.status = query.status as AccountStatus;
    if (query.search) {
      const q = query.search;
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
        { phone: { contains: q } },
        { publicId: { contains: q, mode: 'insensitive' } },
        { clinic: { name: { contains: q, mode: 'insensitive' } } },
      ];
    }
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.doctor.count({ where }),
      this.prisma.doctor.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: doctorInclude,
      }),
    ]);
    return {
      data: rows.map((d, i) => ({ sn: skip + i + 1, ...this.toPublic(d) })),
      meta: paginateMeta(total, page, limit),
    };
  }

  async get(id: string) {
    const doctor = await this.prisma.doctor.findUnique({
      where: { id },
      include: doctorInclude,
    });
    if (!doctor) throw new NotFoundException('Doctor not found');
    return this.toPublic(doctor);
  }

  async create(dto: CreateDoctorDto) {
    await this.ensureClinic(dto.clinicId);
    const count = await this.prisma.doctor.count();
    try {
      const doctor = await this.prisma.doctor.create({
        data: {
          publicId: padId('DOC', 1 + count, 3),
          name: dto.name.trim(),
          email: dto.email.trim().toLowerCase(),
          passwordHash: await bcrypt.hash(dto.password, BCRYPT_ROUNDS),
          clinicId: dto.clinicId,
          phone: dto.phone?.trim() || null,
          status: dto.status,
        },
        include: doctorInclude,
      });
      return this.toPublic(doctor);
    } catch (err) {
      this.rethrowUnique(err);
    }
  }

  async update(id: string, dto: UpdateDoctorDto) {
    await this.get(id);
    if (dto.clinicId) await this.ensureClinic(dto.clinicId);
    try {
      const doctor = await this.prisma.doctor.update({
        where: { id },
        data: {
          name: dto.name?.trim(),
          email: dto.email?.trim().toLowerCase(),
          clinicId: dto.clinicId,
          phone: dto.phone === undefined ? undefined : dto.phone.trim() || null,
          status: dto.status,
          ...(dto.password ? { passwordHash: await bcrypt.hash(dto.password, BCRYPT_ROUNDS) } : {}),
        },
        include: doctorInclude,
      });
      return this.toPublic(doctor);
    } catch (err) {
      this.rethrowUnique(err);
    }
  }

  async remove(id: string) {
    await this.get(id);
    await this.prisma.doctor.update({
      where: { id },
      data: { status: 'INACTIVE' },
    });
    return { success: true };
  }

  async login(dto: DoctorLoginDto) {
    const doctor = await this.prisma.doctor.findUnique({
      where: { email: dto.email.trim().toLowerCase() },
      include: doctorInclude,
    });
    if (!doctor || !(await bcrypt.compare(dto.password, doctor.passwordHash))) {
      throw new UnauthorizedException('Invalid credentials');
    }
    if (doctor.status !== 'ACTIVE') throw new UnauthorizedException('Account disabled');
    if (doctor.clinic.status !== 'ACTIVE' || doctor.clinic.deletedAt) {
      throw new UnauthorizedException('Clinic is inactive');
    }
    await this.prisma.doctor.update({
      where: { id: doctor.id },
      data: { lastLoginAt: new Date() },
    });
    const tokens = await this.auth.issueTokens('DOCTOR', doctor.id, doctor.email);
    return {
      doctor: this.toPublic(doctor),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  async me(doctorId: string) {
    return this.get(doctorId);
  }

  async refresh(refreshToken: string | undefined) {
    if (!refreshToken) throw new UnauthorizedException();
    const stored = await this.prisma.refreshToken.findUnique({
      where: { hashedToken: hashToken(refreshToken) },
    });
    if (!stored || stored.revokedAt || stored.expiresAt < new Date() || stored.subjectType !== 'DOCTOR') {
      throw new UnauthorizedException();
    }
    const doctor = await this.prisma.doctor.findUnique({ where: { id: stored.subjectId } });
    if (!doctor || doctor.status !== 'ACTIVE') throw new UnauthorizedException();
    await this.prisma.refreshToken.update({ where: { id: stored.id }, data: { revokedAt: new Date() } });
    const tokens = await this.auth.issueTokens('DOCTOR', doctor.id, doctor.email);
    return { accessToken: tokens.accessToken, refreshToken: tokens.refreshToken };
  }

  private async ensureClinic(clinicId: string) {
    const clinic = await this.prisma.clinic.findFirst({
      where: { id: clinicId, deletedAt: null },
    });
    if (!clinic) throw new NotFoundException('Clinic not found');
    if (clinic.status !== 'ACTIVE') throw new BadRequestException('Clinic is inactive');
  }

  private toPublic(doctor: Prisma.DoctorGetPayload<{ include: { clinic: true } }>) {
    return {
      id: doctor.id,
      publicId: doctor.publicId,
      name: doctor.name,
      email: doctor.email,
      phone: doctor.phone,
      avatarUrl: doctor.avatarUrl,
      status: doctor.status,
      clinicId: doctor.clinicId,
      clinic: {
        id: doctor.clinic.id,
        publicId: doctor.clinic.publicId,
        name: doctor.clinic.name,
        city: doctor.clinic.city,
        address: doctor.clinic.address,
      },
      lastLoginAt: doctor.lastLoginAt,
      createdAt: doctor.createdAt,
    };
  }

  private rethrowUnique(err: unknown): never {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new ConflictException('Email is already in use');
    }
    throw err;
  }
}
