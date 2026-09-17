import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';

function cookieExtractor(req: Request) {
  return req?.cookies?.access_token ?? null;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        ExtractJwt.fromAuthHeaderAsBearerToken(),
        cookieExtractor,
      ]),
      ignoreExpiration: false,
      secretOrKey: config.get<string>('JWT_ACCESS_SECRET', 'change-me'),
    });
  }

  async validate(payload: { sub: string; typ: 'ADMIN' | 'USER' | 'DOCTOR'; email?: string }) {
    if (payload.typ === 'ADMIN') {
      const admin = await this.prisma.admin.findUnique({ where: { id: payload.sub } });
      if (!admin || admin.status !== 'ACTIVE') throw new UnauthorizedException();
      return { sub: admin.id, typ: 'ADMIN' as const, email: admin.email, name: admin.name };
    }
    if (payload.typ === 'DOCTOR') {
      const doctor = await this.prisma.doctor.findUnique({
        where: { id: payload.sub },
        include: { clinic: true },
      });
      if (!doctor || doctor.status !== 'ACTIVE') throw new UnauthorizedException();
      if (doctor.clinic.status !== 'ACTIVE' || doctor.clinic.deletedAt) {
        throw new UnauthorizedException('Clinic is inactive');
      }
      return {
        sub: doctor.id,
        typ: 'DOCTOR' as const,
        email: doctor.email,
        name: doctor.name,
        clinicId: doctor.clinicId,
      };
    }
    const user = await this.prisma.appUser.findUnique({ where: { id: payload.sub } });
    if (!user || user.status !== 'ACTIVE') throw new UnauthorizedException();
    return { sub: user.id, typ: 'USER' as const, phone: user.phone ?? undefined, name: user.name };
  }
}
