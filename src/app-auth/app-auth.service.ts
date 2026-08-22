import { BadRequestException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from '../auth/auth.service';
import { DeviceTokenDto, RequestOtpDto, VerifyOtpDto } from './dto/otp.dto';
import { padId } from '../common/ids';
import { hashToken } from '../common/crypto';

@Injectable()
export class AppAuthService {
  private readonly logger = new Logger(AppAuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {}

  async requestOtp(dto: RequestOtpDto) {
    const purpose = dto.purpose ?? 'LOGIN';
    const code = process.env.NODE_ENV === 'production' ? String(Math.floor(100000 + Math.random() * 900000)) : '123456';
    const codeHash = await bcrypt.hash(code, 8);
    await this.prisma.otpChallenge.updateMany({
      where: { phone: dto.phone, purpose, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    await this.prisma.otpChallenge.create({
      data: {
        phone: dto.phone,
        purpose,
        codeHash,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      },
    });
    this.logger.log(`OTP for ${dto.phone} (${purpose}): ${code}`);
    return { sent: true, devCode: process.env.NODE_ENV === 'production' ? undefined : code };
  }

  async verifyOtp(dto: VerifyOtpDto) {
    const purpose = dto.purpose ?? 'LOGIN';
    const challenge = await this.prisma.otpChallenge.findFirst({
      where: { phone: dto.phone, purpose, consumedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!challenge || challenge.expiresAt < new Date()) {
      throw new UnauthorizedException('OTP expired or not found');
    }
    if (challenge.attempts >= 5) throw new UnauthorizedException('Too many attempts');
    const ok =
      (process.env.NODE_ENV !== 'production' && dto.code === '123456') ||
      (await bcrypt.compare(dto.code, challenge.codeHash));
    if (!ok) {
      await this.prisma.otpChallenge.update({
        where: { id: challenge.id },
        data: { attempts: { increment: 1 } },
      });
      throw new UnauthorizedException('Invalid OTP');
    }
    await this.prisma.otpChallenge.update({
      where: { id: challenge.id },
      data: { consumedAt: new Date() },
    });

    let user = await this.prisma.appUser.findUnique({ where: { phone: dto.phone } });
    if (!user) {
      const count = await this.prisma.appUser.count();
      user = await this.prisma.appUser.create({
        data: {
          publicId: String(10001 + count),
          memberCode: padId('K', 1000 + count),
          name: dto.name?.trim() || `User ${dto.phone.slice(-4)}`,
          phone: dto.phone,
          wallet: { create: { balanceCents: 0 } },
        },
      });
    }
    await this.prisma.appUser.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    const tokens = await this.auth.issueTokens('USER', user.id, user.phone);
    return {
      user: this.publicUser(user),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  async me(userId: string) {
    const user = await this.prisma.appUser.findUnique({
      where: { id: userId },
      include: { wallet: true },
    });
    if (!user) throw new UnauthorizedException();
    return this.publicUser(user);
  }

  async registerDevice(userId: string, dto: DeviceTokenDto) {
    return this.prisma.deviceToken.upsert({
      where: { fcmToken: dto.fcmToken },
      create: { userId, platform: dto.platform, fcmToken: dto.fcmToken },
      update: { userId, platform: dto.platform },
    });
  }

  async refresh(refreshToken: string | undefined) {
    if (!refreshToken) throw new UnauthorizedException();
    const stored = await this.prisma.refreshToken.findUnique({
      where: { hashedToken: hashToken(refreshToken) },
    });
    if (!stored || stored.revokedAt || stored.expiresAt < new Date() || stored.subjectType !== 'USER') {
      throw new UnauthorizedException();
    }
    const user = await this.prisma.appUser.findUnique({ where: { id: stored.subjectId } });
    if (!user) throw new UnauthorizedException();
    await this.prisma.refreshToken.update({ where: { id: stored.id }, data: { revokedAt: new Date() } });
    const tokens = await this.auth.issueTokens('USER', user.id, user.phone);
    return { accessToken: tokens.accessToken, refreshToken: tokens.refreshToken };
  }

  async updateProfile(userId: string, data: { name?: string; email?: string; city?: string; countryCode?: string }) {
    if (!data.name && !data.email && !data.city && !data.countryCode) {
      throw new BadRequestException('Nothing to update');
    }
    const user = await this.prisma.appUser.update({
      where: { id: userId },
      data: {
        name: data.name,
        email: data.email,
        city: data.city,
        countryCode: data.countryCode,
      },
    });
    return this.publicUser(user);
  }

  private publicUser(user: {
    id: string;
    publicId: string;
    memberCode: string;
    name: string;
    email: string | null;
    phone: string;
    city: string | null;
    countryCode: string;
    status: string;
    avatarUrl?: string | null;
    wallet?: { balanceCents: number } | null;
  }) {
    return {
      id: user.id,
      publicId: user.publicId,
      memberCode: user.memberCode,
      name: user.name,
      email: user.email,
      phone: user.phone,
      city: user.city,
      countryCode: user.countryCode,
      status: user.status,
      avatarUrl: user.avatarUrl,
      walletBalanceCents: user.wallet?.balanceCents ?? null,
    };
  }
}
