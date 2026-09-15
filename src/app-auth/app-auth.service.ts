import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { AppUser, OtpPurpose, Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomBytes, randomInt } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from '../auth/auth.service';
import { MailService } from '../mail/mail.service';
import { FirebaseService } from '../firebase/firebase.service';
import { DeviceTokenDto, RequestOtpDto, VerifyOtpDto } from './dto/otp.dto';
import { RegisterDto } from './dto/register.dto';
import { AppLoginDto } from './dto/login.dto';
import { GoogleLoginDto } from './dto/google-login.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResendOtpDto } from './dto/resend-otp.dto';
import { VerifyEmailOtpDto } from './dto/verify-email-otp.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { padId } from '../common/ids';
import { hashToken } from '../common/crypto';
import { joinName, nameFields } from '../common/name';
import { UpdateAppProfileDto } from './dto/update-app-profile.dto';

const OTP_TTL_SECONDS = 600;
const RESET_TOKEN_TTL_MINUTES = 15;
const MAX_OTP_ATTEMPTS = 5;
const BCRYPT_ROUNDS = 10;

type MailOtpPurpose = typeof OtpPurpose.EMAIL_VERIFY | typeof OtpPurpose.PASSWORD_RESET;

@Injectable()
export class AppAuthService {
  private readonly logger = new Logger(AppAuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
    private readonly mail: MailService,
    private readonly firebase: FirebaseService,
  ) {}

  async register(dto: RegisterDto) {
    if (dto.password !== dto.confirmPassword) {
      throw new BadRequestException('Passwords do not match');
    }

    const email = dto.email.trim().toLowerCase();
    const existingEmail = await this.prisma.appUser.findUnique({ where: { email } });
    if (existingEmail) throw new ConflictException('Email is already registered');

    const count = await this.prisma.appUser.count();
    let user: AppUser;
    try {
      user = await this.prisma.appUser.create({
        data: {
          publicId: String(10001 + count),
          memberCode: padId('K', 1000 + count),
          ...nameFields(dto.name),
          email,
          passwordHash: await bcrypt.hash(dto.password, BCRYPT_ROUNDS),
          wallet: { create: { balanceCents: 0 } },
        },
      });
    } catch (err) {
      this.rethrowUnique(err, 'Email is already registered');
    }

    await this.issueAndSendOtp(user, OtpPurpose.EMAIL_VERIFY);
    const tokens = await this.auth.issueTokens('USER', user.id, user.phone);
    return {
      user: this.publicUser(user),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      verificationRequired: true,
      ...this.devOtpHint(),
    };
  }

  async login(dto: AppLoginDto) {
    const user = await this.prisma.appUser.findUnique({
      where: { email: dto.email.toLowerCase() },
    });
    if (!user?.passwordHash || !(await bcrypt.compare(dto.password, user.passwordHash))) {
      throw new UnauthorizedException('Invalid email or password');
    }
    if (user.status !== 'ACTIVE') throw new UnauthorizedException('Account disabled');

    await this.prisma.appUser.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });
    const tokens = await this.auth.issueTokens('USER', user.id, user.phone);
    return {
      user: this.publicUser(user),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  async googleLogin(dto: GoogleLoginDto) {
    const decoded = await this.firebase.verifyGoogleIdToken(dto.idToken);
    const email = decoded.email?.trim().toLowerCase();
    if (!email) throw new BadRequestException('Google account has no email');

    const firebaseUid = decoded.uid;
    const name = decoded.name?.trim() || email.split('@')[0];
    const avatarUrl = decoded.picture ?? null;
    const emailVerifiedAt = decoded.email_verified ? new Date() : null;

    let user =
      (await this.prisma.appUser.findUnique({ where: { firebaseUid } })) ??
      (await this.prisma.appUser.findUnique({ where: { email } }));
    let isNewUser = false;

    if (user) {
      if (user.status !== 'ACTIVE') throw new UnauthorizedException('Account disabled');
      if (user.firebaseUid && user.firebaseUid !== firebaseUid) {
        throw new ConflictException('Email is already linked to another account');
      }
      user = await this.prisma.appUser.update({
        where: { id: user.id },
        data: {
          firebaseUid,
          lastLoginAt: new Date(),
          emailVerifiedAt: user.emailVerifiedAt ?? emailVerifiedAt,
          avatarUrl: user.avatarUrl || avatarUrl,
          email: user.email ?? email,
        },
      });
    } else {
      const count = await this.prisma.appUser.count();
      try {
        user = await this.prisma.appUser.create({
          data: {
            publicId: String(10001 + count),
            memberCode: padId('K', 1000 + count),
            ...nameFields(name),
            email,
            firebaseUid,
            avatarUrl,
            emailVerifiedAt,
            lastLoginAt: new Date(),
            wallet: { create: { balanceCents: 0 } },
          },
        });
        isNewUser = true;
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          user =
            (await this.prisma.appUser.findUnique({ where: { firebaseUid } })) ??
            (await this.prisma.appUser.findUnique({ where: { email } }));
          if (!user) this.rethrowUnique(err, 'Email is already registered');
          if (user.status !== 'ACTIVE') throw new UnauthorizedException('Account disabled');
        } else {
          this.rethrowUnique(err, 'Email is already registered');
        }
      }
    }

    if (!user) throw new UnauthorizedException('Google sign-in failed');

    const tokens = await this.auth.issueTokens('USER', user.id, user.phone);
    return {
      user: this.publicUser(user),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      isNewUser,
    };
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const user = await this.prisma.appUser.findUnique({
      where: { email: dto.email.toLowerCase() },
    });
    if (user) {
      await this.issueAndSendOtp(user, OtpPurpose.PASSWORD_RESET);
    }
    return {
      message: 'OTP sent to your email',
      expiresIn: OTP_TTL_SECONDS,
      ...this.devOtpHint(),
    };
  }

  async resendOtp(dto: ResendOtpDto) {
    const user = await this.prisma.appUser.findUnique({
      where: { email: dto.email.toLowerCase() },
    });
    if (user) {
      await this.issueAndSendOtp(user, dto.purpose);
    }
    return {
      message: 'OTP sent to your email',
      expiresIn: OTP_TTL_SECONDS,
      ...this.devOtpHint(),
    };
  }

  async verifyEmailOtp(dto: VerifyEmailOtpDto) {
    const email = dto.email.toLowerCase();
    const challenge = await this.prisma.otpChallenge.findFirst({
      where: { email, purpose: dto.purpose, consumedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!challenge) throw new BadRequestException('Invalid or expired OTP');
    if (challenge.expiresAt < new Date()) throw new BadRequestException('OTP has expired');
    if (challenge.attempts >= MAX_OTP_ATTEMPTS) {
      throw new BadRequestException('Maximum OTP attempts exceeded');
    }

    const valid =
      (this.isDevMailOff() && dto.code === '123456') ||
      (await bcrypt.compare(dto.code, challenge.codeHash));
    if (!valid) {
      await this.prisma.otpChallenge.update({
        where: { id: challenge.id },
        data: { attempts: { increment: 1 } },
      });
      throw new BadRequestException('Invalid or expired OTP');
    }

    await this.prisma.otpChallenge.update({
      where: { id: challenge.id },
      data: { consumedAt: new Date() },
    });

    const user = await this.prisma.appUser.findUnique({ where: { email } });
    if (!user) throw new BadRequestException('Invalid or expired OTP');

    if (dto.purpose === OtpPurpose.EMAIL_VERIFY) {
      const verified = await this.prisma.appUser.update({
        where: { id: user.id },
        data: { emailVerifiedAt: new Date(), lastLoginAt: new Date() },
      });
      const tokens = await this.auth.issueTokens('USER', verified.id, verified.phone);
      return {
        message: 'Email verified successfully',
        user: this.publicUser(verified),
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      };
    }

    const resetToken = `rst_${randomBytes(32).toString('base64url')}`;
    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(resetToken),
        expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MINUTES * 60 * 1000),
      },
    });
    return { resetToken };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const stored = await this.prisma.passwordResetToken.findFirst({
      where: {
        tokenHash: hashToken(dto.resetToken),
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
    });
    if (!stored) throw new BadRequestException('Invalid or expired reset token');

    await this.prisma.$transaction([
      this.prisma.appUser.update({
        where: { id: stored.userId },
        data: { passwordHash: await bcrypt.hash(dto.newPassword, BCRYPT_ROUNDS) },
      }),
      this.prisma.passwordResetToken.update({
        where: { id: stored.id },
        data: { usedAt: new Date() },
      }),
      this.prisma.refreshToken.updateMany({
        where: { subjectType: 'USER', subjectId: stored.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    return { message: 'Password updated successfully' };
  }

  async requestOtp(dto: RequestOtpDto) {
    const purpose = dto.purpose ?? 'LOGIN';
    const code = this.generateOtp();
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
        expiresAt: new Date(Date.now() + OTP_TTL_SECONDS * 1000),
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
    if (challenge.attempts >= MAX_OTP_ATTEMPTS) throw new UnauthorizedException('Too many attempts');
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
      try {
        user = await this.prisma.appUser.create({
          data: {
            publicId: String(10001 + count),
            memberCode: padId('K', 1000 + count),
            ...nameFields(dto.name?.trim() || `User ${dto.phone.slice(-4)}`),
            phone: dto.phone,
            wallet: { create: { balanceCents: 0 } },
          },
        });
      } catch (err) {
        this.rethrowUnique(err, 'Phone number is already in use');
      }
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

  async updateProfile(userId: string, data: UpdateAppProfileDto) {
    const hasName = data.name != null;
    const hasFirst = data.firstName != null;
    const hasLast = data.lastName != null;
    if (
      !hasName &&
      !hasFirst &&
      !hasLast &&
      data.dateOfBirth == null &&
      data.gender == null &&
      !data.email &&
      !data.city &&
      !data.countryCode
    ) {
      throw new BadRequestException('Nothing to update');
    }
    const current = await this.prisma.appUser.findUnique({ where: { id: userId } });
    if (!current) throw new UnauthorizedException();

    const email = data.email?.toLowerCase();
    if (email && email !== current.email) {
      const taken = await this.prisma.appUser.findUnique({ where: { email } });
      if (taken) throw new ConflictException('Email is already in use');
    }

    let firstName = current.firstName;
    let lastName = current.lastName;
    let name = current.name;
    if (hasName) {
      const parts = nameFields(data.name!);
      name = parts.name;
      firstName = parts.firstName;
      lastName = parts.lastName;
    }
    if (hasFirst || hasLast) {
      if (hasFirst) firstName = data.firstName!.trim() || null;
      if (hasLast) lastName = data.lastName!.trim() || null;
      name = joinName(firstName, lastName, name);
    }

    const user = await this.prisma.appUser.update({
      where: { id: userId },
      data: {
        name,
        firstName,
        lastName,
        city: data.city,
        countryCode: data.countryCode,
        ...(data.dateOfBirth != null ? { dateOfBirth: new Date(data.dateOfBirth) } : {}),
        ...(data.gender != null ? { gender: data.gender } : {}),
        ...(email && email !== current.email
          ? { email, emailVerifiedAt: null }
          : email
            ? { email }
            : {}),
      },
    });

    if (email && email !== current.email) {
      await this.issueAndSendOtp(user, OtpPurpose.EMAIL_VERIFY);
    }

    return this.publicUser(user);
  }

  private rethrowUnique(err: unknown, message: string): never {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new ConflictException(message);
    }
    throw err;
  }

  private async issueAndSendOtp(
    user: { id: string; email: string | null },
    purpose: MailOtpPurpose,
  ) {
    if (!user.email) throw new BadRequestException('User has no email');

    const code = this.generateOtp();
    const codeHash = await bcrypt.hash(code, BCRYPT_ROUNDS);
    const email = user.email.toLowerCase();

    await this.prisma.otpChallenge.updateMany({
      where: { email, purpose, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    await this.prisma.otpChallenge.create({
      data: {
        email,
        purpose,
        codeHash,
        expiresAt: new Date(Date.now() + OTP_TTL_SECONDS * 1000),
      },
    });

    try {
      await this.mail.sendOtp(email, code, purpose, OTP_TTL_SECONDS);
    } catch (err) {
      this.logger.error(`Failed to send ${purpose} OTP to ${email}`, err);
      throw new ServiceUnavailableException('Failed to send verification email');
    }
  }

  private generateOtp(): string {
    if (this.isDevMailOff()) return '123456';
    return String(randomInt(100000, 1000000));
  }

  private isDevMailOff() {
    return process.env.NODE_ENV !== 'production' && process.env.MAIL_ENABLED?.trim() !== 'true';
  }

  private devOtpHint() {
    return this.isDevMailOff() ? { devCode: '123456' } : {};
  }

  private publicUser(user: {
    id: string;
    publicId: string;
    memberCode: string;
    name: string;
    firstName?: string | null;
    lastName?: string | null;
    dateOfBirth?: Date | null;
    gender?: string | null;
    email: string | null;
    phone: string | null;
    city: string | null;
    countryCode: string;
    status: string;
    emailVerifiedAt?: Date | null;
    avatarUrl?: string | null;
    wallet?: { balanceCents: number } | null;
  }) {
    return {
      id: user.id,
      publicId: user.publicId,
      memberCode: user.memberCode,
      name: user.name,
      firstName: user.firstName ?? null,
      lastName: user.lastName ?? null,
      dateOfBirth: user.dateOfBirth ? user.dateOfBirth.toISOString().slice(0, 10) : null,
      gender: user.gender ?? null,
      email: user.email,
      phone: user.phone,
      city: user.city,
      countryCode: user.countryCode,
      status: user.status,
      emailVerified: user.emailVerifiedAt != null,
      avatarUrl: user.avatarUrl,
      walletBalanceCents: user.wallet?.balanceCents ?? null,
    };
  }
}
