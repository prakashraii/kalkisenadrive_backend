import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'crypto';
import type { Response } from 'express';
import { hashToken } from '../common/crypto';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ChangePasswordDto } from './dto/change-password.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async login(dto: LoginDto, res: Response) {
    const admin = await this.prisma.admin.findUnique({ where: { email: dto.email } });
    if (!admin || !(await bcrypt.compare(dto.password, admin.passwordHash))) {
      throw new UnauthorizedException('Invalid credentials');
    }
    if (admin.status !== 'ACTIVE') throw new UnauthorizedException('Account disabled');
    const tokens = await this.issueTokens('ADMIN', admin.id, admin.email, res);
    return {
      admin: { id: admin.id, email: admin.email, name: admin.name, role: admin.role, avatarUrl: admin.avatarUrl },
      accessToken: tokens.accessToken,
    };
  }

  async me(adminId: string) {
    const admin = await this.prisma.admin.findUnique({
      where: { id: adminId },
      select: { id: true, email: true, name: true, role: true, avatarUrl: true },
    });
    if (!admin) throw new UnauthorizedException();
    return admin;
  }

  async updateProfile(adminId: string, dto: UpdateProfileDto, res: Response) {
    const admin = await this.prisma.admin.findUnique({ where: { id: adminId } });
    if (!admin) throw new UnauthorizedException();
    const email = dto.email.trim();
    if (email !== admin.email) {
      const taken = await this.prisma.admin.findUnique({ where: { email } });
      if (taken) throw new ConflictException('Email is already in use');
    }
    try {
      const updated = await this.prisma.admin.update({
        where: { id: adminId },
        data: { name: dto.name.trim(), email, avatarUrl: dto.avatarUrl },
        select: { id: true, email: true, name: true, role: true, avatarUrl: true },
      });
      if (email !== admin.email) await this.issueTokens('ADMIN', updated.id, updated.email, res);
      return updated;
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('Email is already in use');
      }
      throw err;
    }
  }

  async changePassword(adminId: string, dto: ChangePasswordDto) {
    const admin = await this.prisma.admin.findUnique({ where: { id: adminId } });
    if (!admin) throw new UnauthorizedException();
    if (!(await bcrypt.compare(dto.currentPassword, admin.passwordHash))) {
      throw new BadRequestException('Current password is incorrect');
    }
    await this.prisma.admin.update({
      where: { id: adminId },
      data: { passwordHash: await bcrypt.hash(dto.newPassword, 10) },
    });
    return { success: true };
  }

  async refresh(refreshToken: string | undefined, res: Response) {
    if (!refreshToken) throw new UnauthorizedException();
    const hashed = hashToken(refreshToken);
    const stored = await this.prisma.refreshToken.findUnique({ where: { hashedToken: hashed } });
    if (!stored || stored.revokedAt || stored.expiresAt < new Date() || stored.subjectType !== 'ADMIN') {
      throw new UnauthorizedException();
    }
    const admin = await this.prisma.admin.findUnique({ where: { id: stored.subjectId } });
    if (!admin) throw new UnauthorizedException();
    await this.prisma.refreshToken.update({ where: { id: stored.id }, data: { revokedAt: new Date() } });
    const tokens = await this.issueTokens('ADMIN', admin.id, admin.email, res);
    return { accessToken: tokens.accessToken };
  }

  async logout(refreshToken: string | undefined, res: Response) {
    if (refreshToken) {
      const hashed = hashToken(refreshToken);
      await this.prisma.refreshToken.updateMany({
        where: { hashedToken: hashed },
        data: { revokedAt: new Date() },
      });
    }
    this.clearCookies(res);
    return { success: true };
  }

  async issueTokens(
    typ: 'ADMIN' | 'USER' | 'DOCTOR',
    subjectId: string,
    emailOrPhone?: string | null,
    res?: Response,
  ) {
    const accessToken = await this.jwt.signAsync(
      {
        sub: subjectId,
        typ,
        email: typ === 'USER' ? undefined : emailOrPhone,
        phone: typ === 'USER' ? emailOrPhone ?? undefined : undefined,
      },
      {
        secret: this.config.get('JWT_ACCESS_SECRET', 'change-me'),
        expiresIn: this.config.get('JWT_ACCESS_EXPIRES', '15m'),
      },
    );
    const rawRefresh = randomUUID() + randomUUID();
    const refreshToken = await this.jwt.signAsync(
      { sub: subjectId, typ, jti: rawRefresh },
      {
        secret: this.config.get('JWT_REFRESH_SECRET', 'change-me-refresh'),
        expiresIn: this.config.get('JWT_REFRESH_EXPIRES', '7d'),
      },
    );
    await this.prisma.refreshToken.create({
      data: {
        hashedToken: hashToken(refreshToken),
        subjectType: typ,
        subjectId,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });
    if (res) this.setCookies(res, accessToken, refreshToken);
    return { accessToken, refreshToken };
  }

  private setCookies(res: Response, accessToken: string, refreshToken: string) {
    const secure = this.config.get('COOKIE_SECURE') === 'true';
    res.cookie('access_token', accessToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure,
      path: '/',
      maxAge: 15 * 60 * 1000,
    });
    res.cookie('refresh_token', refreshToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure,
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
  }

  private clearCookies(res: Response) {
    res.clearCookie('access_token', { path: '/' });
    res.clearCookie('refresh_token', { path: '/' });
  }
}
